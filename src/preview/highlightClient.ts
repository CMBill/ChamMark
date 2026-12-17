import type { HighlightResult } from '@streamdown/code';

export type Highlighter = typeof import('./codeHighlight')['codeHighlighter'];
export type CodeLanguage = Parameters<Highlighter['supportsLanguage']>[0];
export type HighlightLine = HighlightResult['tokens'][number];

let highlighterPromise: Promise<Highlighter> | null = null;

/** Load Shiki (and its themes/language data) only when the first highlight is needed. */
export function loadCodeHighlighter(): Promise<Highlighter> {
  if (!highlighterPromise) {
    highlighterPromise = import('./codeHighlight').then((module) => module.codeHighlighter);
  }
  return highlighterPromise;
}
