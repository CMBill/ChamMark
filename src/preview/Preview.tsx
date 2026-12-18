import React from 'react';
import { MARKDOWN_CONTENT, MarkdownWindow } from './window';
import { AssetStore, AssetStoreContext } from './assets';
import { MarkdownView } from './MarkdownView';
import { scrollToFragment as jumpToFragment } from './headings';
import type { LinkActions } from './components';
import { FindBar } from './find';
import { OutlinePanel } from './outline';
import type { ScrollSync } from './scrollSync';

const LARGE_FILE_CHARACTERS = 512000;

class PreviewErrorBoundary extends React.Component<
  { content: string; children: React.ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidUpdate(previous: { content: string }) {
    if (previous.content !== this.props.content && this.state.failed) {
      this.setState({ failed: false });
    }
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="preview-error" role="alert">
          <div className="preview-error-title">预览不可用</div>
          <pre className="preview-error-source">{this.props.content}</pre>
        </div>
      );
    }
    return this.props.children;
  }
}

export type PreviewProps = {
  content: string;
  filePath: string;
  directory: FileSystemDirectoryHandle;
  onOpenFile: (path: string) => void;
  onNotice: (message: string) => void;
  findOpen: boolean;
  findFocusNonce: number;
  onFindClose: () => void;
  outlineOpen: boolean;
  onOutlineClose: () => void;
  scrollSync?: ScrollSync;
};

export function Preview({
  content,
  filePath,
  directory,
  onOpenFile,
  onNotice,
  findOpen,
  findFocusNonce,
  onFindClose,
  outlineOpen,
  onOutlineClose,
  scrollSync,
}: PreviewProps) {
  const scrollerRef = React.useRef<HTMLDivElement>(null);
  const blockWindow = React.useMemo(() => new MarkdownWindow(), []);
  const assets = React.useMemo(() => new AssetStore(directory, filePath), [directory, filePath]);

  React.useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    scroller.scrollTop = 0;
    assets.attach(scroller);
    const unregister = scrollSync?.register(scroller);
    return () => {
      unregister?.();
      assets.dispose();
    };
  }, [assets, scrollSync]);

  const actions = React.useMemo<LinkActions>(
    () => ({
      filePath,
      openFile: onOpenFile,
      showNotice: onNotice,
      scrollToFragment: (fragment: string) => {
        const scroller = scrollerRef.current;
        const container = scroller?.querySelector<HTMLElement>(`[${MARKDOWN_CONTENT}]`);
        if (!scroller || !container) return;
        const release = blockWindow.hold(undefined, true);
        jumpToFragment(fragment, container, scroller);
        window.requestAnimationFrame(() => release());
      },
    }),
    [blockWindow, filePath, onOpenFile, onNotice],
  );

  const largeFileKb = content.length > LARGE_FILE_CHARACTERS ? Math.round(content.length / 1024) : null;

  return (
    <div className="preview">
      <div className="preview-scroll" ref={scrollerRef}>
        {largeFileKb !== null && (
          <div className="large-file-note" role="note">
            该文件较大（{largeFileKb} KB），预览可能受限
          </div>
        )}
        <AssetStoreContext.Provider value={assets}>
          <PreviewErrorBoundary content={content}>
            <MarkdownView content={content} filePath={filePath} blockWindow={blockWindow} actions={actions} />
          </PreviewErrorBoundary>
        </AssetStoreContext.Provider>
      </div>
      {findOpen && (
        <FindBar
          scrollerRef={scrollerRef}
          blockWindow={blockWindow}
          focusNonce={findFocusNonce}
          onClose={onFindClose}
        />
      )}
      {outlineOpen && (
        <OutlinePanel scrollerRef={scrollerRef} blockWindow={blockWindow} onClose={onOutlineClose} />
      )}
    </div>
  );
}
