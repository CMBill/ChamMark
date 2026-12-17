import React from 'react';

const LANGUAGE_PATTERN = /(?:^|\s)language-([\w#+.-]+)/;

/** Flatten the text inside a rendered <pre>/<code> subtree. */
export function flattenText(node: React.ReactNode): string {
  if (typeof node === 'string') return node;
  if (typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(flattenText).join('');
  if (React.isValidElement(node)) {
    const children = (node.props as { children?: React.ReactNode }).children;
    return children === undefined ? '' : flattenText(children);
  }
  return '';
}

/** Read the fence language from the direct children of a <pre> element. */
export function readCodeLanguage(children: React.ReactNode): string {
  for (const candidate of React.Children.toArray(children)) {
    if (!React.isValidElement(candidate)) continue;
    const className = (candidate.props as { className?: unknown }).className;
    if (typeof className !== 'string') continue;
    const match = LANGUAGE_PATTERN.exec(className);
    if (match) return match[1];
  }
  return 'text';
}

/**
 * A raw <pre> ignores one final line break (the one that ends its last line),
 * so drop exactly one before rendering explicit line spans.
 */
export function stripFinalLineBreak(value: string): string {
  if (value.endsWith('\r\n')) return value.slice(0, -2);
  if (value.endsWith('\n')) return value.slice(0, -1);
  return value;
}

export function readCodeBlock(children: React.ReactNode): { language: string; code: string } {
  return {
    language: readCodeLanguage(children),
    code: stripFinalLineBreak(flattenText(children)),
  };
}
