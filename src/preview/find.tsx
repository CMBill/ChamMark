import React from 'react';
import { findMatchRanges, locateMatch, type TextPiece } from './findRanges';
import { MARKDOWN_CONTENT, type MarkdownWindow } from './window';

const SEARCH_DEBOUNCE_MS = 120;
const SKIP_ANCESTOR_SELECTOR =
  'svg, script, style, template, .katex-mathml, .md-copy-button, .md-wrap-button';
const SEARCH_LINE_SELECTOR = '.md-code-line, .source-line';
const HIGHLIGHT_ALL = 'md-find';
const HIGHLIGHT_CURRENT = 'md-find-current';

function isExcludedElement(element: Element, root: HTMLElement): boolean {
  if (!root.contains(element)) return true;
  if (element.closest(SKIP_ANCESTOR_SELECTOR)) return true;
  // Content inside a closed <details> is only searchable when it belongs to
  // the details element's direct <summary>.
  let current: Element | null = element;
  while (current && current !== root) {
    const parentElement: Element | null = current.parentElement;
    if (parentElement && parentElement.tagName === 'DETAILS' && !parentElement.hasAttribute('open')) {
      const summary = Array.from(parentElement.children).find((child) => child.tagName === 'SUMMARY') ?? null;
      if (current !== summary) return true;
    }
    current = parentElement;
  }
  return false;
}

function isExcludedText(text: Text, root: HTMLElement): boolean {
  const parent = text.parentElement;
  if (!parent) return true;
  return isExcludedElement(parent, root);
}

type RangeTextPiece = TextPiece & { node: Text };

function pushCodeLineRanges(doc: Document, pieces: RangeTextPiece[], query: string, ranges: Range[]): void {
  const joined = pieces.map((piece) => piece.node.nodeValue ?? '').join('');
  for (const match of findMatchRanges(joined, query)) {
    const located = locateMatch(pieces, match);
    if (!located) continue;
    const range = doc.createRange();
    range.setStart(pieces[located.startPiece].node, located.startOffset);
    range.setEnd(pieces[located.endPiece].node, located.endOffset);
    if (range.getClientRects().length === 0) continue;
    ranges.push(range);
  }
}

/** Collect visible, non-overlapping text matches within `container`. */
export function findPreviewRanges(container: HTMLElement, query: string): Range[] {
  if (!query.trim()) return [];
  const doc = container.ownerDocument;
  const walker = doc.createTreeWalker(container, NodeFilter.SHOW_TEXT);
  const ranges: Range[] = [];
  const handled = new WeakSet<Text>();
  const processedLines = new WeakSet<Element>();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node as Text;
    if (handled.has(text) || isExcludedText(text, container)) continue;
    const line = text.parentElement?.closest(SEARCH_LINE_SELECTOR) ?? null;
    if (line && container.contains(line)) {
      // Search each highlighted code/source line as one logical string so a
      // query can span token spans, then map the match back to a DOM Range.
      if (processedLines.has(line)) continue;
      processedLines.add(line);
      const pieces: RangeTextPiece[] = [];
      let offset = 0;
      const lineWalker = doc.createTreeWalker(line, NodeFilter.SHOW_TEXT);
      for (let lineNode = lineWalker.nextNode(); lineNode; lineNode = lineWalker.nextNode()) {
        const pieceNode = lineNode as Text;
        if (isExcludedText(pieceNode, container)) continue;
        const value = pieceNode.nodeValue ?? '';
        if (value.length === 0) continue;
        pieces.push({ node: pieceNode, start: offset, end: offset + value.length });
        offset += value.length;
        handled.add(pieceNode);
      }
      if (pieces.length > 0) pushCodeLineRanges(doc, pieces, query, ranges);
      continue;
    }
    const value = text.nodeValue ?? '';
    for (const match of findMatchRanges(value, query)) {
      const range = doc.createRange();
      range.setStart(text, match.start);
      range.setEnd(text, match.end);
      if (range.getClientRects().length === 0) continue;
      ranges.push(range);
    }
  }
  return ranges;
}

type FindBarProps = {
  scrollerRef: React.RefObject<HTMLDivElement | null>;
  blockWindow?: MarkdownWindow;
  focusNonce: number;
  onClose: () => void;
};

export function FindBar({ scrollerRef, blockWindow, focusNonce, onClose }: FindBarProps) {
  const [query, setQuery] = React.useState('');
  const [ranges, setRanges] = React.useState<Range[]>([]);
  const [index, setIndex] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const queryRef = React.useRef(query);
  queryRef.current = query;
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  const performScan = React.useCallback(
    (keepIndex: boolean) => {
      const container = scrollerRef.current?.querySelector<HTMLElement>(`[${MARKDOWN_CONTENT}]`);
      if (!container) {
        setRanges([]);
        setIndex(0);
        return;
      }
      const nextRanges = findPreviewRanges(container, queryRef.current);
      setRanges(nextRanges);
      setIndex((previous) => {
        if (nextRanges.length === 0) return 0;
        return keepIndex ? Math.min(previous, nextRanges.length - 1) : 0;
      });
    },
    [scrollerRef],
  );

  const scheduleScan = React.useCallback(
    (delay: number, keepIndex: boolean) => {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        performScan(keepIndex);
      }, delay);
    },
    [performScan],
  );

  // Highlight registry: rebuilt whenever the matches or the current match change.
  React.useEffect(() => {
    const registry = window.CSS?.highlights;
    const HighlightCtor = window.Highlight;
    if (!registry || typeof HighlightCtor !== 'function') return;
    if (ranges.length > 0) {
      const all = new HighlightCtor();
      for (const range of ranges) all.add(range);
      registry.set(HIGHLIGHT_ALL, all);
      const currentRange = ranges[Math.min(index, ranges.length - 1)];
      const current = new HighlightCtor(currentRange);
      current.priority = 1;
      registry.set(HIGHLIGHT_CURRENT, current);
    } else {
      registry.delete(HIGHLIGHT_ALL);
      registry.delete(HIGHLIGHT_CURRENT);
    }
    return () => {
      registry.delete(HIGHLIGHT_ALL);
      registry.delete(HIGHLIGHT_CURRENT);
    };
  }, [ranges, index]);

  // Take the global hold while the find bar is open; scan after mutations settle.
  // Source view has no windowed blocks, so `blockWindow` is optional there.
  React.useEffect(() => {
    const release = blockWindow?.hold(undefined);
    const container = scrollerRef.current?.querySelector<HTMLElement>(`[${MARKDOWN_CONTENT}]`);
    let observer: MutationObserver | null = null;
    if (container) {
      observer = new MutationObserver(() => {
        if (!queryRef.current.trim()) return;
        scheduleScan(SEARCH_DEBOUNCE_MS, true);
      });
      observer.observe(container, { childList: true, subtree: true, characterData: true });
    }
    if (queryRef.current.trim()) scheduleScan(0, true);
    return () => {
      observer?.disconnect();
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      release?.();
    };
  }, [blockWindow, scheduleScan, scrollerRef]);

  React.useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [focusNonce]);

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      onCloseRef.current();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Scroll the current match to the center of the scroll viewport.
  React.useEffect(() => {
    const scroller = scrollerRef.current;
    const range = ranges[index];
    if (!scroller || !range) return;
    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return;
    const view = scroller.getBoundingClientRect();
    scroller.scrollTop += rect.top + rect.height / 2 - (view.top + view.height / 2);
  }, [ranges, index, scrollerRef]);

  const total = ranges.length;
  const goNext = React.useCallback(() => {
    setIndex((current) => (total === 0 ? 0 : (current + 1) % total));
  }, [total]);
  const goPrevious = React.useCallback(() => {
    setIndex((current) => (total === 0 ? 0 : (current - 1 + total) % total));
  }, [total]);

  const handleQueryChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = event.target.value;
    setQuery(value);
    queryRef.current = value;
    if (!value.trim()) {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setRanges([]);
      setIndex(0);
      return;
    }
    scheduleScan(SEARCH_DEBOUNCE_MS, false);
  };

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      if (event.shiftKey) goPrevious();
      else goNext();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
    }
  };

  const displayIndex = total > 0 ? Math.min(index, total - 1) + 1 : 0;

  return (
    <div className="find-bar" role="search" aria-label="页内查找">
      <input
        ref={inputRef}
        className="find-input"
        type="text"
        value={query}
        onChange={handleQueryChange}
        onKeyDown={handleInputKeyDown}
        placeholder="在文件中查找"
        aria-label="在文件中查找"
        spellCheck={false}
      />
      <span className="find-count" aria-live="polite">
        {displayIndex} / {total}
      </span>
      <button type="button" className="button" onClick={goPrevious} disabled={total === 0}>
        上一个
      </button>
      <button type="button" className="button" onClick={goNext} disabled={total === 0}>
        下一个
      </button>
      <button type="button" className="button" onClick={onClose} aria-label="关闭查找">
        关闭
      </button>
    </div>
  );
}
