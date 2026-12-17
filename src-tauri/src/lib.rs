use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_dialog::DialogExt;

const MAX_FILE_BYTES: u64 = 256 * 1024 * 1024;

#[derive(Default)]
pub struct AppState {
    roots: Mutex<HashMap<String, PathBuf>>,
    pending_files: Mutex<Vec<OpenFilePayload>>,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenFilePayload {
    root_id: String,
    root_name: String,
    file_path: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PickedDirectory {
    root_id: String,
    name: String,
}

#[derive(Serialize)]
struct DirectoryEntry {
    name: String,
    kind: &'static str,
}

fn is_markdown_path(path: &Path) -> bool {
    path.extension()
        .and_then(|extension| extension.to_str())
        .map(|extension| {
            let lower = extension.to_ascii_lowercase();
            lower == "md" || lower == "markdown"
        })
        .unwrap_or(false)
}

fn register_root(state: &AppState, directory: &Path) -> Result<(String, String), String> {
    let canonical = directory
        .canonicalize()
        .map_err(|error| format!("无法读取该文件夹: {error}"))?;
    if !canonical.is_dir() {
        return Err("不是文件夹".to_string());
    }
    let name = canonical
        .file_name()
        .and_then(|value| value.to_str())
        .map(str::to_string)
        .unwrap_or_else(|| canonical.display().to_string());
    let root_id = uuid::Uuid::new_v4().to_string();
    state
        .roots
        .lock()
        .map_err(|_| "state unavailable".to_string())?
        .insert(root_id.clone(), canonical);
    Ok((root_id, name))
}

fn payload_for_file(state: &AppState, path: &Path) -> Result<OpenFilePayload, String> {
    let canonical = path
        .canonicalize()
        .map_err(|error| format!("无法读取该文件: {error}"))?;
    if !canonical.is_file() || !is_markdown_path(&canonical) {
        return Err("只能打开 Markdown 文件".to_string());
    }
    let parent = canonical
        .parent()
        .ok_or_else(|| "无法确定文件所在目录".to_string())?;
    let (root_id, root_name) = register_root(state, parent)?;
    let file_name = canonical
        .file_name()
        .and_then(|value| value.to_str())
        .ok_or_else(|| "无效的文件名".to_string())?
        .to_string();
    Ok(OpenFilePayload {
        root_id,
        root_name,
        file_path: file_name,
    })
}

fn markdown_path_from_arg(arg: &str, cwd: &Path) -> Option<PathBuf> {
    let trimmed = arg.trim();
    if trimmed.is_empty() || trimmed.starts_with('-') {
        return None;
    }
    let raw_path = if trimmed.to_ascii_lowercase().starts_with("file://") {
        url::Url::parse(trimmed).ok()?.to_file_path().ok()?
    } else {
        let candidate = PathBuf::from(trimmed);
        if candidate.is_absolute() {
            candidate
        } else {
            cwd.join(candidate)
        }
    };
    if !raw_path.is_file() || !is_markdown_path(&raw_path) {
        return None;
    }
    raw_path.canonicalize().ok()
}

fn collect_markdown_arg<I: IntoIterator<Item = String>>(args: I, cwd: &Path) -> Option<PathBuf> {
    args.into_iter()
        .find_map(|arg| markdown_path_from_arg(&arg, cwd))
}

fn normalize_relative(path: &str) -> Result<Vec<&str>, String> {
    if path.is_empty() {
        return Ok(Vec::new());
    }
    if path.contains('\0') || path.contains('\\') || path.starts_with('/') {
        return Err("无效的路径".to_string());
    }
    let mut segments = Vec::new();
    for segment in path.split('/') {
        if segment.is_empty() || segment == "." {
            continue;
        }
        if segment == ".." {
            return Err("路径超出已打开的文件夹".to_string());
        }
        segments.push(segment);
    }
    Ok(segments)
}

fn resolve_in_root(state: &AppState, root_id: &str, relative: &str) -> Result<PathBuf, String> {
    let root = state
        .roots
        .lock()
        .map_err(|_| "state unavailable".to_string())?
        .get(root_id)
        .cloned()
        .ok_or_else(|| "文件夹已失效".to_string())?;
    let segments = normalize_relative(relative)?;
    let mut candidate = root.clone();
    for segment in segments {
        candidate.push(segment);
    }
    let canonical = candidate
        .canonicalize()
        .map_err(|error| format!("无法读取文件或文件夹: {error}"))?;
    if !canonical.starts_with(&root) {
        return Err("路径超出已打开的文件夹".to_string());
    }
    Ok(canonical)
}

fn push_open_file(app: &AppHandle, payload: OpenFilePayload) {
    let state = app.state::<AppState>();
    if let Ok(mut pending) = state.pending_files.lock() {
        pending.push(payload);
    }
    let _ = app.emit("open-file", ());
}

fn focus_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[tauri::command]
async fn pick_directory(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<PickedDirectory>, String> {
    let (sender, receiver) = tokio::sync::oneshot::channel();
    app.dialog().file().pick_folder(move |folder| {
        let _ = sender.send(folder);
    });
    let folder = receiver
        .await
        .map_err(|_| "文件夹选择已取消".to_string())?;
    let Some(file_path) = folder else {
        return Ok(None);
    };
    let path = file_path.into_path().map_err(|error| error.to_string())?;
    let (root_id, name) = register_root(&state, &path)?;
    Ok(Some(PickedDirectory { root_id, name }))
}

#[tauri::command]
fn read_directory(
    state: State<'_, AppState>,
    root_id: String,
    path: String,
) -> Result<Vec<DirectoryEntry>, String> {
    let directory = resolve_in_root(&state, &root_id, &path)?;
    let mut entries = Vec::new();
    for entry in std::fs::read_dir(&directory).map_err(|error| error.to_string())? {
        let entry = entry.map_err(|error| error.to_string())?;
        let metadata = match std::fs::metadata(entry.path()) {
            Ok(metadata) => metadata,
            Err(_) => continue,
        };
        let kind = if metadata.is_dir() {
            "directory"
        } else if metadata.is_file() {
            "file"
        } else {
            continue;
        };
        entries.push(DirectoryEntry {
            name: entry.file_name().to_string_lossy().into_owned(),
            kind,
        });
    }
    Ok(entries)
}

#[tauri::command]
fn read_file(
    state: State<'_, AppState>,
    root_id: String,
    path: String,
) -> Result<tauri::ipc::Response, String> {
    let file = resolve_in_root(&state, &root_id, &path)?;
    let metadata = std::fs::metadata(&file).map_err(|error| error.to_string())?;
    if !metadata.is_file() {
        return Err("不是文件".to_string());
    }
    if metadata.len() > MAX_FILE_BYTES {
        return Err("文件过大".to_string());
    }
    let bytes = std::fs::read(&file).map_err(|error| error.to_string())?;
    Ok(tauri::ipc::Response::new(bytes))
}

#[tauri::command]
fn open_external(url: String) -> Result<(), String> {
    let parsed = url::Url::parse(&url).map_err(|_| "无效的链接".to_string())?;
    match parsed.scheme() {
        "http" | "https" | "mailto" => tauri_plugin_opener::open_url(url, None::<&str>)
            .map_err(|error| error.to_string()),
        _ => Err("不支持的链接类型".to_string()),
    }
}

#[tauri::command]
fn drain_pending_files(state: State<'_, AppState>) -> Result<Vec<OpenFilePayload>, String> {
    let mut pending = state
        .pending_files
        .lock()
        .map_err(|_| "state unavailable".to_string())?;
    Ok(std::mem::take(&mut *pending))
}

#[tauri::command]
fn open_dropped_file(state: State<'_, AppState>, path: String) -> Result<OpenFilePayload, String> {
    payload_for_file(&state, Path::new(&path))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, argv, cwd| {
            let cwd = PathBuf::from(cwd);
            let state = app.state::<AppState>();
            if let Some(path) = collect_markdown_arg(argv, &cwd) {
                if let Ok(payload) = payload_for_file(&state, &path) {
                    push_open_file(app, payload);
                }
            }
            focus_main_window(app);
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![
            pick_directory,
            read_directory,
            read_file,
            open_external,
            drain_pending_files,
            open_dropped_file
        ])
        .setup(|app| {
            let cwd = std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."));
            let state = app.state::<AppState>();
            if let Some(path) = collect_markdown_arg(std::env::args().skip(1), &cwd) {
                if let Ok(payload) = payload_for_file(&state, &path) {
                    if let Ok(mut pending) = state.pending_files.lock() {
                        pending.push(payload);
                    }
                }
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running ChamMark");
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(name: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!("chammark-test-{name}-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        dir
    }

    #[test]
    fn normalize_relative_accepts_safe_segments() {
        assert_eq!(normalize_relative("").unwrap(), Vec::<&str>::new());
        assert_eq!(normalize_relative("short/article.md").unwrap(), vec!["short", "article.md"]);
        assert_eq!(normalize_relative("a//./b.md").unwrap(), vec!["a", "b.md"]);
        assert_eq!(normalize_relative("中文 标题.md").unwrap(), vec!["中文 标题.md"]);
    }

    #[test]
    fn normalize_relative_rejects_traversal_and_bad_paths() {
        assert!(normalize_relative("../outside.md").is_err());
        assert!(normalize_relative("a/../../outside.md").is_err());
        assert!(normalize_relative("a/../b.md").is_err());
        assert!(normalize_relative("/etc/passwd").is_err());
        assert!(normalize_relative("images\\dot.png").is_err());
        assert!(normalize_relative("a\0b.md").is_err());
    }

    #[test]
    fn resolve_in_root_keeps_reads_inside_the_registered_folder() {
        let dir = temp_dir("resolve");
        std::fs::create_dir_all(dir.join("short/images")).unwrap();
        std::fs::write(dir.join("short/article.md"), "# 文章").unwrap();
        std::fs::write(dir.join("short/images/dot.png"), [1u8, 2, 3]).unwrap();
        let outside = dir.parent().unwrap().join(format!("chammark-outside-{}.md", uuid::Uuid::new_v4()));
        std::fs::write(&outside, "outside").unwrap();

        let state = AppState::default();
        let (root_id, _) = register_root(&state, &dir).unwrap();
        let file = resolve_in_root(&state, &root_id, "short/article.md").unwrap();
        assert_eq!(std::fs::read_to_string(file).unwrap(), "# 文章");
        let image = resolve_in_root(&state, &root_id, "short/images/dot.png").unwrap();
        assert_eq!(std::fs::read(image).unwrap(), vec![1u8, 2, 3]);
        assert!(resolve_in_root(&state, &root_id, "../").is_err());
        assert!(resolve_in_root(&state, &root_id, "short/missing.md").is_err());
        assert!(resolve_in_root(&state, "unknown-root", "a.md").is_err());
        assert!(resolve_in_root(&state, &root_id, &outside.to_string_lossy()).is_err());

        let _ = std::fs::remove_file(outside);
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn markdown_args_find_a_file_and_ignore_other_arguments() {
        let dir = temp_dir("args");
        let file = dir.join("note.md");
        let other = dir.join("image.png");
        std::fs::write(&file, "# Note").unwrap();
        std::fs::write(&other, [0u8]).unwrap();
        let cwd = std::env::current_dir().unwrap();

        assert_eq!(
            markdown_path_from_arg(file.to_str().unwrap(), &cwd),
            Some(file.canonicalize().unwrap())
        );
        assert_eq!(markdown_path_from_arg(&format!("file://{}", file.to_string_lossy().replace('\\', "/")), &cwd), Some(file.canonicalize().unwrap()));
        assert_eq!(markdown_path_from_arg(other.to_str().unwrap(), &cwd), None);
        assert_eq!(markdown_path_from_arg("--flag", &cwd), None);
        assert_eq!(markdown_path_from_arg("missing.md", &cwd), None);
        assert_eq!(
            collect_markdown_arg(
                vec!["chammark.exe".to_string(), other.to_string_lossy().into_owned(), file.to_string_lossy().into_owned()],
                &cwd,
            ),
            Some(file.canonicalize().unwrap())
        );
        assert_eq!(collect_markdown_arg(vec!["chammark.exe".to_string()], &cwd), None);

        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn payload_for_file_registers_the_parent_folder_and_rejects_non_markdown() {
        let dir = temp_dir("payload");
        let file = dir.join("doc.markdown");
        let text = dir.join("notes.txt");
        std::fs::write(&file, "# Doc").unwrap();
        std::fs::write(&text, "text").unwrap();
        let state = AppState::default();

        let payload = payload_for_file(&state, &file).unwrap();
        assert_eq!(payload.file_path, "doc.markdown");
        assert!(state.roots.lock().unwrap().contains_key(&payload.root_id));
        assert!(payload_for_file(&state, &text).is_err());
        assert!(payload_for_file(&state, &dir.join("missing.md")).is_err());

        let _ = std::fs::remove_dir_all(dir);
    }
}
