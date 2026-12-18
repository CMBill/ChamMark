import React from 'react';
import { stripFinalLineBreak } from './codeText';
import { renderHighlightedLine } from './codeTokens';
import { FindBar } from './find';
import type { ScrollSync } from './scrollSync';
import { useSourceHighlight } from './useSourceHighlight';

export type SourceViewProps = {
  content: string;
  findOpen: boolean;
  findFocusNonce: number;
  onFindClose: () => void;
  scrollSync?: ScrollSync;
};

/** Read-only raw Markdown source, including frontmatter and math delimiters. */
export function SourceView({ content, findOpen, findFocusNonce, onFindClose, scrollSync }: SourceViewProps) {
  const scrollerRef = React.useRef<HTMLDivElement>(null);
  const displayContent = stripFinalLineBreak(content);
  const highlighted = useSourceHighlight(displayContent);

  React.useLayoutEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const unregister = scrollSync?.register(scroller);
    return () => unregister?.();
  }, [scrollSync]);

  return (
    <div className="source-view" role="region" aria-label="Markdown 源码">
      <div className="preview-scroll source-scroll" ref={scrollerRef} tabIndex={0}>
        <pre className="source-code" data-markdown-content="">
          {highlighted
            ? highlighted.map((line, lineIndex) => (
              <span key={lineIndex} className="source-line">
                {renderHighlightedLine(line)}
              </span>
            ))
            : displayContent}
        </pre>
      </div>
      {findOpen && (
        <FindBar
          scrollerRef={scrollerRef}
          focusNonce={findFocusNonce}
          onClose={onFindClose}
        />
      )}
    </div>
  );
}
