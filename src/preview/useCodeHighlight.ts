import React from 'react';
import type { HighlightResult } from '@streamdown/code';

type Highlighter = typeof import('./codeHighlight')['codeHighlighter'];
type CodeLanguage = Parameters<Highlighter['supportsLanguage']>[0];
type HighlightState = { key: string; result: HighlightResult | null };

let highlighterPromise: Promise<Highlighter> | null = null;

function loadCodeHighlighter(): Promise<Highlighter> {
  if (!highlighterPromise) {
    highlighterPromise = import('./codeHighlight').then((module) => module.codeHighlighter);
  }
  return highlighterPromise;
}

/**
 * Highlight one code block in the background. The Shiki module and language
 * grammars are loaded on demand; until they are ready the caller renders the
 * original plain text.
 */
export function useCodeHighlight(language: string, code: string): HighlightResult | null {
  const key = `${language}\u0000${code}`;
  const [state, setState] = React.useState<HighlightState | null>(null);

  React.useEffect(() => {
    if (!code) return;
    let active = true;
    const requestKey = key;
    void loadCodeHighlighter()
      .then((highlighter) => {
        if (!active) return;
        const codeLanguage = language as CodeLanguage;
        if (!highlighter.supportsLanguage(codeLanguage)) {
          setState({ key: requestKey, result: null });
          return;
        }
        const immediate = highlighter.highlight(
          { code, language: codeLanguage, themes: highlighter.getThemes(), isIncomplete: false },
          (result) => {
            if (active) setState({ key: requestKey, result });
          },
        );
        setState({ key: requestKey, result: immediate });
      })
      .catch(() => {
        if (active) setState({ key: requestKey, result: null });
      });
    return () => {
      active = false;
    };
  }, [key, language, code]);

  return state && state.key === key ? state.result : null;
}
