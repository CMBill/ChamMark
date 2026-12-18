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

  test('adds a copy button to the right of the code block language bar', () => {
    const Pre = markdownComponents.pre as React.ComponentType<{ children?: React.ReactNode }>;
    const html = renderToStaticMarkup(
      React.createElement(
        Pre,
        null,
        React.createElement('code', { className: 'language-bash' }, 'echo "hello"\n'),
      ),
    );
    expect(html).toContain('class="md-code-header"');
    expect(html).toContain('class="md-code-lang">bash</span>');
    expect(html).toContain('class="md-block-actions"');
    expect(html).toContain('class="md-wrap-button"');
    expect(html).toContain('aria-label="开启代码自动换行"');
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain('class="md-copy-button"');
    expect(html).toContain('aria-label="复制代码"');
    expect(html).toContain('class="md-copy-icon"');
    expect(html).not.toContain('复制</span>');
    expect(html.indexOf('md-wrap-button')).toBeLessThan(html.indexOf('md-copy-button'));
    expect(html).toContain('echo &quot;hello&quot;');
  });

  test('adds a copy button above a display math block with its TeX source', () => {
    const Div = markdownComponents.div as React.ComponentType<{
      children?: React.ReactNode;
      className?: string;
      node?: { properties?: Record<string, unknown> };
    }>;
    const html = renderToStaticMarkup(
      React.createElement(
        Div,
        {
          className: 'md-math-block',
          node: { properties: { 'data-math-source': 'E = mc^2' } },
        },
        React.createElement('span', { className: 'katex-display' }, '公式'),
      ),
    );
    expect(html).toContain('class="md-math-block"');
    expect(html).not.toContain('md-math-toolbar');
    expect(html).toContain('aria-label="复制公式"');
    expect(html).toContain('class="katex-display"');
    expect(html).toContain('class="md-copy-button"');
  });

  test('places a table copy button above the top-right of the table', () => {
    const Table = markdownComponents.table as React.ComponentType<{ children?: React.ReactNode }>;
    const html = renderToStaticMarkup(
      React.createElement(
        Table,
        null,
        React.createElement(
          'thead',
          null,
          React.createElement('tr', null, React.createElement('th', null, '列')),
        ),
        React.createElement(
          'tbody',
          null,
          React.createElement('tr', null, React.createElement('td', null, '值')),
        ),
      ),
    );
    expect(html).toContain('class="md-table-block"');
    expect(html).toContain('class="md-table-toolbar"');
    expect(html).toContain('aria-label="开启表格自动换行"');
    expect(html).toContain('aria-label="复制表格"');
    expect(html).toContain('class="md-table-scroll"');
    expect(html.indexOf('md-wrap-button')).toBeLessThan(html.indexOf('md-copy-button'));
    expect(html.indexOf('md-table-toolbar')).toBeLessThan(html.indexOf('md-table-scroll'));
    expect(html).toContain('<th>列</th>');
    expect(html).toContain('<td>值</td>');
  });
});
