// @vitest-environment happy-dom
import { afterEach, describe, expect, test } from 'vitest';
import { tableToMarkdown } from './tableText';

function parseTable(html: string): HTMLTableElement {
  document.body.innerHTML = html;
  const table = document.querySelector('table');
  if (!table) throw new Error('missing table');
  return table;
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('tableToMarkdown', () => {
  test('serializes header alignment, escapes pipes, collapses breaks and pads rows', () => {
    const table = parseTable(`
      <table>
        <thead>
          <tr><th align="left">名称</th><th align="center">说明</th><th align="right">值</th></tr>
        </thead>
        <tbody>
          <tr><td>A | B</td><td>第一行<br>第二行</td><td>42</td></tr>
          <tr><td>只有一格</td></tr>
        </tbody>
      </table>
    `);
    expect(tableToMarkdown(table)).toBe([
      '| 名称 | 说明 | 值 |',
      '| :--- | :---: | ---: |',
      '| A \\| B | 第一行 第二行 | 42 |',
      '| 只有一格 |  |  |',
    ].join('\n'));
  });

  test('uses the first row as header when there is no thead', () => {
    const table = parseTable(`
      <table>
        <tr><td>键</td><td>值</td></tr>
        <tr><td>a</td><td>1</td></tr>
      </table>
    `);
    expect(tableToMarkdown(table)).toBe('| 键 | 值 |\n| --- | --- |\n| a | 1 |');
  });

  test('restores formulas from KaTeX annotations and keeps image alt and checkboxes', () => {
    const table = parseTable(`
      <table>
        <thead><tr><th>公式</th><th>图片</th><th>完成</th></tr></thead>
        <tbody>
          <tr>
            <td>
              <span class="katex">
                <span class="katex-mathml">
                  <math><semantics><annotation encoding="application/x-tex">E = mc^2</annotation></semantics></math>
                </span>
                <span class="katex-html" aria-hidden="true">E=mc2</span>
              </span>
            </td>
            <td><img alt="示意图" src="diagram.png"></td>
            <td><input type="checkbox" checked></td>
          </tr>
        </tbody>
      </table>
    `);
    expect(tableToMarkdown(table)).toBe([
      '| 公式 | 图片 | 完成 |',
      '| --- | --- | --- |',
      '| $E = mc^2$ | 示意图 | [x] |',
    ].join('\n'));
  });

  test('returns an empty string for an empty table', () => {
    expect(tableToMarkdown(document.createElement('table'))).toBe('');
  });
});
