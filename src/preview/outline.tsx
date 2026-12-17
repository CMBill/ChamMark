import React from 'react';
import { readHeadings, scrollElementToTop, type PreviewHeading } from './headings';
import { MARKDOWN_CONTENT, type MarkdownWindow } from './window';

type OutlinePanelProps = {
  scrollerRef: React.RefObject<HTMLDivElement | null>;
  blockWindow: MarkdownWindow;
  onClose: () => void;
};

export function OutlinePanel({ scrollerRef, blockWindow, onClose }: OutlinePanelProps) {
  const panelRef = React.useRef<HTMLDivElement | null>(null);
  const [headings, setHeadings] = React.useState<PreviewHeading[]>([]);
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  React.useEffect(() => {
    const release = blockWindow.hold(undefined);
    const container = scrollerRef.current?.querySelector<HTMLElement>(`[${MARKDOWN_CONTENT}]`);
    let frame = 0;
    const scan = () => {
      const current = scrollerRef.current?.querySelector<HTMLElement>(`[${MARKDOWN_CONTENT}]`);
      setHeadings(current ? readHeadings(current) : []);
    };
    const scheduleScan = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        scan();
      });
    };
    scan();
    let observer: MutationObserver | null = null;
    if (container) {
      observer = new MutationObserver(scheduleScan);
      observer.observe(container, { childList: true, subtree: true, characterData: true });
    }
    // Blocks mount after the hold; read headings once more on the next frame.
    scheduleScan();
    return () => {
      observer?.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
      release();
    };
  }, [blockWindow, scrollerRef]);

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onCloseRef.current();
    };
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (panelRef.current?.contains(target)) return;
      if (target.closest('[data-outline-toggle]')) return;
      onCloseRef.current();
    };
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('pointerdown', handlePointerDown, true);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('pointerdown', handlePointerDown, true);
    };
  }, []);

  const select = (heading: PreviewHeading) => {
    const scroller = scrollerRef.current;
    if (scroller) scrollElementToTop(heading.element, scroller, 16);
    onCloseRef.current();
  };

  const shallowest = headings.reduce((minimum, heading) => Math.min(minimum, heading.level), 6);

  return (
    <div ref={panelRef} className="outline-panel" role="dialog" aria-label="大纲">
      <div className="outline-title">大纲</div>
      {headings.length === 0 ? (
        <div className="outline-empty">没有标题</div>
      ) : (
        <ul className="outline-list">
          {headings.map((heading, index) => (
            <li key={index}>
              <button
                type="button"
                className="outline-item"
                data-heading-level={heading.level}
                style={{ paddingInlineStart: `${(heading.level - shallowest) * 12 + 10}px` }}
                onClick={() => select(heading)}
              >
                {heading.text}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
