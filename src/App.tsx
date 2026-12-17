import React from 'react';
import { listMarkdownFiles, pickDirectory, readFileByPath } from './files/directory';
import { Preview } from './preview/Preview';

export type Theme = 'light' | 'dark';

type Notice = { id: number; text: string };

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

  const loadTokenRef = React.useRef(0);
  const noticeIdRef = React.useRef(0);
  const directoryRef = React.useRef<FileSystemDirectoryHandle | null>(null);
  directoryRef.current = directory;
  const selectedPathRef = React.useRef<string | null>(null);
  selectedPathRef.current = selectedPath;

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
      setDirectory(handle);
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
      setFindOpen(false);
      setOutlineOpen(false);
      setSidebarOpen(false);
      setNotice(null);
    } catch {
      if (token !== loadTokenRef.current) return;
      showNotice('无法读取该文件');
    }
  }, [showNotice]);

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

  return (
    <div className="app">
      <aside className="sidebar" data-open={sidebarOpen ? 'true' : 'false'}>
        <div className="sidebar-header">
          <button type="button" className="button primary" onClick={() => void openFolder()}>
            打开文件夹
          </button>
        </div>
        <nav className="file-list" aria-label="Markdown 文件">
          {directory === null ? (
            <div className="file-list-empty">尚未打开文件夹</div>
          ) : files.length === 0 ? (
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
            <button type="button" className="button" disabled={!selectedPath} onClick={openFind}>
              查找
            </button>
            <button
              type="button"
              className="button"
              data-outline-toggle=""
              data-active={outlineOpen ? 'true' : undefined}
              disabled={!selectedPath}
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
        <div className="content">
          {selectedPath !== null && content !== null && directory !== null ? (
            <Preview
              key={selectedPath}
              content={content}
              filePath={selectedPath}
              directory={directory}
              onOpenFile={handleOpenFileFromPreview}
              onNotice={showNotice}
              findOpen={findOpen}
              findFocusNonce={findFocusNonce}
              onFindClose={closeFind}
              outlineOpen={outlineOpen}
              onOutlineClose={closeOutline}
            />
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
