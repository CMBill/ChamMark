import React from 'react';
import type { HighlightResult } from '@streamdown/code';

export type CodeToken = HighlightResult['tokens'][number][number];
export type HighlightLine = readonly CodeToken[];

export function codeTokenStyle(token: CodeToken): React.CSSProperties | undefined {
  const light = token.htmlStyle?.color ?? token.color;
  const dark = token.htmlStyle?.['--shiki-dark'] ?? light;
  const variables: Record<string, string> = {};
  if (light) variables['--md-code-token-light'] = light;
  if (dark) variables['--md-code-token-dark'] = dark;
  return Object.keys(variables).length > 0 ? (variables as React.CSSProperties) : undefined;
}

/** Render one highlighted line's token spans (empty lines keep their line box). */
export function renderHighlightedLine(line: HighlightLine): React.ReactNode {
  const hasContent = line.some((token) => token.content.length > 0);
  if (!hasContent) return '\n';
  return line.map((token, tokenIndex) => (
    <span key={tokenIndex} className="md-code-token" style={codeTokenStyle(token)}>
      {token.content}
    </span>
  ));
}
