import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import { markdownComponents } from './components';

type BlockquoteProps = {
  children?: React.ReactNode;
  'data-alert'?: string;
  dataAlert?: string;
};

const Blockquote = markdownComponents.blockquote as React.ComponentType<BlockquoteProps>;

describe('markdownComponents', () => {
  test('renders strong emphasis as a native strong element', () => {
    const Strong = markdownComponents.strong as React.ComponentType<{ children?: React.ReactNode }>;
    expect(renderToStaticMarkup(React.createElement(Strong, null, '粗体'))).toBe('<strong>粗体</strong>');
  });

  test('renders GitHub-style title and icon for every alert kind', () => {
    const expected: [string, string][] = [
      ['note', 'Note'],
      ['tip', 'Tip'],
      ['important', 'Important'],
      ['warning', 'Warning'],
      ['caution', 'Caution'],
    ];
    for (const [kind, title] of expected) {
      const html = renderToStaticMarkup(
        React.createElement(Blockquote, { 'data-alert': kind }, React.createElement('p', null, '内容')),
      );
      expect(html).toContain(`data-alert="${kind}"`);
      expect(html).toContain('class="md-alert-title"');
      expect(html).toContain('class="md-alert-icon"');
      expect(html).toContain(`<span>${title}</span>`);
      expect(html).toContain('<p>内容</p>');
    }
  });

  test('renders no alert title for plain or unknown blockquotes', () => {
    expect(renderToStaticMarkup(React.createElement(Blockquote, null, '引用'))).toBe('<blockquote>引用</blockquote>');
    expect(
      renderToStaticMarkup(React.createElement(Blockquote, { 'data-alert': 'evil' }, '引用')),
    ).toBe('<blockquote>引用</blockquote>');
  });

  test('accepts camelCase alert props from raw HTML attributes', () => {
    const html = renderToStaticMarkup(React.createElement(Blockquote, { dataAlert: 'tip' }, '内容'));
    expect(html).toContain('data-alert="tip"');
    expect(html).toContain('<span>Tip</span>');
  });
});
