// @vitest-environment happy-dom
import React from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, test, vi } from 'vitest';

vi.mock('./useCodeHighlight', () => ({ useCodeHighlight: () => null }));

import { markdownComponents } from './components';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const cleanups: (() => void)[] = [];

function mount(element: React.ReactElement): HTMLDivElement {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  act(() => root.render(element));
  cleanups.push(() => {
    act(() => root.unmount());
    container.remove();
  });
  return container;
}

afterEach(() => {
  while (cleanups.length > 0) cleanups.pop()?.();
});

function act(callback: () => void): void {
  React.act(callback);
}

describe('wrap toggle buttons', () => {
  test('toggles wrapping on a code block and keeps wrap left of copy', () => {
    const Pre = markdownComponents.pre as React.ComponentType<{ children?: React.ReactNode }>;
    const container = mount(
      React.createElement(
        Pre,
        null,
        React.createElement('code', { className: 'language-bash' }, 'echo "a long line"\n'),
      ),
    );
    const block = container.querySelector('.md-code-block');
    const button = container.querySelector('.md-wrap-button') as HTMLButtonElement;
    const actions = Array.from(container.querySelectorAll('.md-block-actions > button')).map(
      (element) => element.className,
    );
    expect(actions).toEqual(['md-wrap-button', 'md-copy-button']);
    expect(block?.hasAttribute('data-wrap')).toBe(false);
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.getAttribute('aria-label')).toBe('开启代码自动换行');

    act(() => button.click());
    expect(block?.getAttribute('data-wrap')).toBe('true');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.getAttribute('aria-label')).toBe('关闭代码自动换行');

    act(() => button.click());
    expect(block?.hasAttribute('data-wrap')).toBe(false);
    expect(button.getAttribute('aria-pressed')).toBe('false');
  });

  test('toggles wrapping on a table independently', () => {
    const Table = markdownComponents.table as React.ComponentType<{ children?: React.ReactNode }>;
    const container = mount(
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
    const block = container.querySelector('.md-table-block');
    const button = container.querySelector('.md-wrap-button') as HTMLButtonElement;
    expect(block?.hasAttribute('data-wrap')).toBe(false);
    expect(button.getAttribute('aria-label')).toBe('开启表格自动换行');

    act(() => button.click());
    expect(block?.getAttribute('data-wrap')).toBe('true');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.getAttribute('aria-label')).toBe('关闭表格自动换行');

    act(() => button.click());
    expect(block?.hasAttribute('data-wrap')).toBe(false);
    expect(button.getAttribute('aria-pressed')).toBe('false');
  });
});
