import React from 'react';
import type { HighlightResult } from '@streamdown/code';
import { loadCodeHighlighter, type CodeLanguage, type HighlightLine } from './highlightClient';
import { overlayFenceLines, scanSourceFences, type SourceFence } from './sourceFences';

/** Larger sources stay plain text so tokenizing cannot stall the preview. */
export const MAX_SOURCE_HIGHLIGHT_CHARS = 512000;

type SourceHighlightState = {
  key: string;
  base: HighlightResult | null;
  fences: ReadonlyMap<string, HighlightLine[]>;
};

/**
 * Highlight Markdown source: the whole file with the Markdown grammar, then
 * each top-level fenced code block with its own language as it becomes ready.
 * Returns null until the base Markdown pass is available (or when skipped).
 */
export function useSourceHighlight(content: string): HighlightLine[] | null {
  const lineCount = React.useMemo(
    () => (content ? content.split('\n').length : 0),
    [content],
  );
  const fences = React.useMemo(
    () => (content && content.length <= MAX_SOURCE_HIGHLIGHT_CHARS ? scanSourceFences(content) : []),
    [content],
  );
  const [state, setState] = React.useState<SourceHighlightState | null>(null);

  React.useEffect(() => {
    if (!content || content.length > MAX_SOURCE_HIGHLIGHT_CHARS) return;
    let active = true;
    const requestContent = content;
    const requestLines = lineCount;
    const requestFences = fences;

    const update = (change: (current: SourceHighlightState) => SourceHighlightState): void => {
      setState((previous) => {
        const current =
          previous && previous.key === requestContent
            ? previous
            : { key: requestContent, base: null, fences: new Map<string, HighlightLine[]>() };
        return change(current);
      });
    };

    const storeFence = (fence: SourceFence, result: HighlightResult): void => {
      const expected = fence.contentEndLine - fence.contentStartLine;
      if (expected <= 0 || result.tokens.length !== expected) return;
      update((current) => {
        const next = new Map(current.fences);
        next.set(fence.id, result.tokens);
        return { ...current, fences: next };
      });
    };

    void loadCodeHighlighter()
      .then((highlighter) => {
        if (!active) return;
        const themes = highlighter.getThemes();
        const markdown = 'markdown' as CodeLanguage;
        if (highlighter.supportsLanguage(markdown)) {
          const immediate = highlighter.highlight(
            { code: content, language: markdown, themes, isIncomplete: false },
            (result) => {
              if (!active || result.tokens.length !== requestLines) return;
              update((current) => ({ ...current, base: result }));
            },
          );
          if (immediate && immediate.tokens.length === requestLines) {
            update((current) => ({ ...current, base: immediate }));
          }
        }

        for (const fence of requestFences) {
          if (!fence.language) continue;
          const language = fence.language as CodeLanguage;
          if (!highlighter.supportsLanguage(language)) continue;
          const immediate = highlighter.highlight(
            { code: fence.code, language, themes, isIncomplete: false },
            (result) => {
              if (active) storeFence(fence, result);
            },
          );
          if (immediate) storeFence(fence, immediate);
        }
      })
      .catch(() => {
        // Keep the plain-text source view if the highlighter cannot load.
      });

    return () => {
      active = false;
    };
  }, [content, fences, lineCount]);

  return React.useMemo(() => {
    if (!state || state.key !== content || !state.base) return null;
    if (state.base.tokens.length !== lineCount) return null;
    return overlayFenceLines(state.base.tokens, fences, state.fences);
  }, [state, content, fences, lineCount]);
}
