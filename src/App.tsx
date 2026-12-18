import React from 'react';
import {
  directoryHandleFromOpenFile,
  drainPendingOpenFiles,
  isTauriRuntime,
  listenFileDrop,
  listenOpenFileSignal,
  openDroppedFile,
  type TauriOpenFilePayload,
} from './desktop/tauri';
import { listMarkdownFiles, pickDirectory, readFileByPath } from './files/directory';
import { Preview } from './preview/Preview';
import { ScrollSync } from './preview/scrollSync';
import { SourceView } from './preview/SourceView';

export type Theme = 'light' | 'dark';

type Notice = { id: number; text: string };
type SourceMode = 'folder' | 'file' | null;
type ViewMode = 'preview' | 'source' | 'split';

export type AppProps = {
  initialTheme?: Theme;
};

export default function App({ initialTheme = 'light' }: AppProps) {
  const [theme, setTheme] = React.useState<Theme>(initialTheme);
  const [directory, setDirectory] = React.useState<FileSystemDirectoryHandle | null>(null);
  const [files, setFiles] = React.useState<string[]>([]);
  const [selectedPath, setSelectedPath] = React.useState<string | null>(null);
  const [content, setContent] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<Notice | null>(null);
  const [sidebarOpen, setSidebarOpen] = React.useState(false);
  const [findOpen, setFindOpen] = React.useState(false);
  const [findFocusNonce, setFindFocusNonce] = React.useState(0);
  const [outlineOpen, setOutlineOpen] = React.useState(false);
  const [mode, setMode] = React.useState<SourceMode>(null);
  const [viewMode, setViewMode] = React.useState<ViewMode>('preview');
  const [splitSwapped, setSplitSwapped] = React.useState(false);
  const previewVisible = viewMode !== 'source';
  const sourceVisible = viewMode !== 'preview';

  const loadTokenRef = React.useRef(0);
  const noticeIdRef = React.useRef(0);
  const scrollProgressRef = React.useRef<Map<string, number>>(new Map());
  const directoryRef = React.useRef<FileSystemDirectoryHandle | null>(null);
  directoryRef.current = directory;
  const selectedPathRef = React.useRef<string | null>(null);
  selectedPathRef.current = selectedPath;
  const modeRef = React.useRef<SourceMode>(null);
  modeRef.current = mode;

  React.useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  React.useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => {
      setNotice((current) => (current && current.id === notice.id ? null : current));
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const showNotice = React.useCallback((text: string) => {
    noticeIdRef.current += 1;
    setNotice({ id: noticeIdRef.current, text });
  }, []);

  const openFolder = React.useCallback(async () => {
    let handle: FileSystemDirectoryHandle | null;
    try {
      handle = await pickDirectory();
    } catch (error) {
      if ((error as { name?: string } | null)?.name === 'AbortError') return;
      showNotice('无法读取该文件夹');
      return;
    }
    if (!handle) return;
    try {
      const list = await listMarkdownFiles(handle);
      loadTokenRef.current += 1;
      directoryRef.current = handle;
      selectedPathRef.current = null;
      modeRef.current = 'folder';
      setDirectory(handle);
      setMode('folder');
      setFiles(list);
      setSelectedPath(null);
      setContent(null);
      setFindOpen(false);
      setOutlineOpen(false);
      setSidebarOpen(false);
      setNotice(null);
    } catch {
      showNotice('无法读取该文件夹');
    }
  }, [showNotice]);

  const openFile = React.useCallback(async (path: string) => {
    const dir = directoryRef.current;
    if (!dir) return;
    if (path === selectedPathRef.current) {
      setSidebarOpen(false);
      return;
    }
    const token = ++loadTokenRef.current;
    try {
      const file = await readFileByPath(dir, path);
      const text = await file.text();
      if (token !== loadTokenRef.current) return;
      selectedPathRef.current = path;
      setSelectedPath(path);
      setContent(text);
      if (modeRef.current === 'file') setFiles([path]);
      setFindOpen(false);
      setOutlineOpen(false);
      setSidebarOpen(false);
      setNotice(null);
    } catch {
      if (token !== loadTokenRef.current) return;
      showNotice('无法读取该文件');
    }
  }, [showNotice]);

  // Open a file coming from Tauri (file association, second instance or drop)
  // without listing its parent folder in the sidebar.
  const openTauriPayload = React.useCallback(async (payload: TauriOpenFilePayload) => {
    const handle = directoryHandleFromOpenFile(payload);
    const token = ++loadTokenRef.current;
    try {
      const file = await readFileByPath(handle, payload.filePath);
      const text = await file.text();
      if (token !== loadTokenRef.current) return;
      directoryRef.current = handle;
      selectedPathRef.current = payload.filePath;
      modeRef.current = 'file';
      setDirectory(handle);
      setMode('file');
      setFiles([payload.filePath]);
      setSelectedPath(payload.filePath);
      setContent(text);
      setFindOpen(false);
      setOutlineOpen(false);
      setSidebarOpen(false);
      setNotice(null);
    } catch {
      if (token !== loadTokenRef.current) return;
      showNotice('无法读取该文件');
    }
  }, [showNotice]);

  React.useEffect(() => {
    if (!isTauriRuntime()) return;
    let disposed = false;
    let unlisten: (() => void) | null = null;
    const drain = async () => {
      try {
        const pending = await drainPendingOpenFiles();
        if (disposed || pending.length === 0) return;
        void openTauriPayload(pending[pending.length - 1]);
      } catch {
        // Ignore IPC failures on startup; the user can still open a folder.
      }
    };
    const setup = async () => {
      try {
        const off = await listenOpenFileSignal(() => {
          void drain();
        });
        if (disposed) {
          off();
          return;
        }
        unlisten = off;
      } catch {
        // Listener setup failed; still try to drain once.
      }
      await drain();
    };
    void setup();
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [openTauriPayload]);

  React.useEffect(() => {
    if (!isTauriRuntime()) return;
    let disposed = false;
    let unlisten: (() => void) | null = null;
    void listenFileDrop((paths) => {
      void (async () => {
        for (const path of paths) {
          try {
            const payload = await openDroppedFile(path);
            if (disposed) return;
            void openTauriPayload(payload);
            return;
          } catch {
            // Try the next dropped path; non-Markdown files are rejected by the backend.
          }
        }
        if (!disposed) showNotice('只能打开 Markdown 文件');
      })();
    })
      .then((off) => {
        if (disposed) off();
        else unlisten = off;
      })
      .catch(() => {});
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [openTauriPayload, showNotice]);

  const handleOpenFileFromPreview = React.useCallback(
    (path: string) => {
      void openFile(path);
    },
    [openFile],
  );

  const closeFind = React.useCallback(() => setFindOpen(false), []);
  const closeOutline = React.useCallback(() => setOutlineOpen(false), []);

  const openFind = React.useCallback(() => {
    if (!selectedPathRef.current) return;
    setFindOpen(true);
    setFindFocusNonce((nonce) => nonce + 1);
  }, []);

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      if (event.key.toLowerCase() !== 'f') return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (!selectedPathRef.current) return;
      event.preventDefault();
      setFindOpen(true);
      setFindFocusNonce((nonce) => nonce + 1);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const toggleTheme = React.useCallback(() => {
    setTheme((current) => (current === 'dark' ? 'light' : 'dark'));
  }, []);

  const selectViewMode = React.useCallback((next: ViewMode) => {
    setFindOpen(false);
    setOutlineOpen(false);
    setViewMode(next);
  }, []);

  const selectSplitMode = React.useCallback(() => {
    if (viewMode === 'split') {
      setSplitSwapped((swapped) => !swapped);
      return;
    }
    selectViewMode('split');
  }, [selectViewMode, viewMode]);

  const scrollSync = React.useMemo(() => {
    const path = selectedPath;
    return new ScrollSync(path !== null ? scrollProgressRef.current.get(path) ?? 0 : 0, (progress) => {
      if (path !== null) scrollProgressRef.current.set(path, progress);
    });
  }, [selectedPath]);

  React.useEffect(() => {
    let second = 0;
    const first = window.requestAnimationFrame(() => {
      second = window.requestAnimationFrame(() => scrollSync.realign());
    });
    return () => {
      window.cancelAnimationFrame(first);
      window.cancelAnimationFrame(second);
    };
  }, [scrollSync, viewMode]);

  return (
    <div className="app">
      <aside className="sidebar" data-open={sidebarOpen ? 'true' : 'false'}>
        <div className="sidebar-header">
          <div className="sidebar-brand">ChamMark</div>
          <button type="button" className="button primary" onClick={() => void openFolder()}>
            打开文件夹
          </button>
        </div>
        <nav className="file-list" aria-label="Markdown 文件">
          {directory === null ? (
            <div className="file-list-empty">尚未打开文件夹</div>
          ) : (
            <>
              {mode === 'file' && <div className="file-list-caption">当前文件</div>}
              {files.length === 0 ? (
                <div className="file-list-empty">没有 Markdown 文件</div>
              ) : (
                <ul>
                  {files.map((path) => (
                    <li key={path}>
                      <button
                        type="button"
                        className="file-item"
                        data-active={path === selectedPath ? 'true' : undefined}
                        title={path}
                        onClick={() => void openFile(path)}
                      >
                        {path}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </nav>
      </aside>
      {sidebarOpen && <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />}
      <main className="main">
        <header className="toolbar">
          <button
            type="button"
            className="button sidebar-toggle"
            aria-label="文件列表"
            onClick={() => setSidebarOpen((open) => !open)}
          >
            文件
          </button>
          <div className="toolbar-path" title={selectedPath ?? undefined}>
            {selectedPath ?? '未打开文件'}
          </div>
          <div className="toolbar-actions">
            <div className="view-switch" role="group" aria-label="视图模式">
              <button
                type="button"
                className="button"
                data-view-toggle="preview"
                data-active={viewMode === 'preview' ? 'true' : undefined}
                aria-pressed={viewMode === 'preview'}
                disabled={!selectedPath}
                onClick={() => selectViewMode('preview')}
              >
                预览
              </button>
              <button
                type="button"
                className="button"
                data-view-toggle="source"
                data-active={viewMode === 'source' ? 'true' : undefined}
                aria-pressed={viewMode === 'source'}
                disabled={!selectedPath}
                onClick={() => selectViewMode('source')}
              >
                源码
              </button>
              <button
                type="button"
                className="button"
                data-view-toggle="split"
                data-active={viewMode === 'split' ? 'true' : undefined}
                aria-pressed={viewMode === 'split'}
                aria-label={viewMode === 'split' ? '切换分栏左右位置' : '源码与预览分栏显示'}
                title={viewMode === 'split' ? '切换源码与预览左右位置' : undefined}
                disabled={!selectedPath}
                onClick={selectSplitMode}
              >
                分栏
              </button>
            </div>
            <button type="button" className="button" disabled={!selectedPath} onClick={openFind}>
              查找
            </button>
            <button
              type="button"
              className="button"
              data-outline-toggle=""
              data-active={outlineOpen && previewVisible ? 'true' : undefined}
              disabled={!selectedPath || !previewVisible}
              onClick={() => setOutlineOpen((open) => !open)}
            >
              大纲
            </button>
            <button
              type="button"
              className="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? '切换到亮色主题' : '切换到暗色主题'}
            >
              {theme === 'dark' ? '亮色' : '暗色'}
            </button>
          </div>
        </header>
        {notice && (
          <div className="notice" role="alert">
            {notice.text}
          </div>
        )}
        <div
          className="content"
          data-layout={viewMode}
          data-split-swapped={splitSwapped ? 'true' : undefined}
        >
          {selectedPath !== null && content !== null && directory !== null ? (
            <>
              {sourceVisible && (
                <SourceView
                  key={selectedPath}
                  content={content}
                  findOpen={findOpen && viewMode === 'source'}
                  findFocusNonce={findFocusNonce}
                  onFindClose={closeFind}
                  scrollSync={scrollSync}
                />
              )}
              <div
                className="preview-pane"
                data-hidden={!previewVisible ? 'true' : undefined}
                aria-hidden={!previewVisible ? true : undefined}
                inert={!previewVisible ? true : undefined}
              >
                <Preview
                  key={selectedPath}
                  content={content}
                  filePath={selectedPath}
                  directory={directory}
                  onOpenFile={handleOpenFileFromPreview}
                  onNotice={showNotice}
                  findOpen={findOpen && previewVisible}
                  findFocusNonce={findFocusNonce}
                  onFindClose={closeFind}
                  outlineOpen={outlineOpen && previewVisible}
                  onOutlineClose={closeOutline}
                  scrollSync={scrollSync}
                />
              </div>
            </>
          ) : (
            <div className="empty-state">
              <p>打开一个文件夹，然后选择 Markdown 文件开始预览。</p>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
