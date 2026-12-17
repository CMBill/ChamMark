import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkRehype from 'remark-rehype';
import rehypeSanitize from 'rehype-sanitize';
import { defaultRehypePlugins } from 'streamdown';
import type { Element, Root, RootContent } from 'hast';
import { rehypeMarkdownPolicy } from './policy';
import { markdownSchema } from './schema';
import { remarkAlerts } from './plugins';

function render(markdown: string, filePath = 'short/article.md'): Root {
  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm, { singleTilde: false })
    .use(remarkAlerts)
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(defaultRehypePlugins.raw as never)
    .use(rehypeMarkdownPolicy, { filePath })
    .use(rehypeSanitize, markdownSchema);
  return processor.runSync(processor.parse(markdown)) as Root;
}

function elements(tree: Root | Element, predicate: (element: Element) => boolean = () => true): Element[] {
  const out: Element[] = [];
  const walk = (node: Root | RootContent): void => {
    if (node.type === 'element') {
      if (predicate(node)) out.push(node);
      for (const child of node.children) walk(child);
    } else if ('children' in node) {
      for (const child of node.children) walk(child as RootContent);
    }
  };
  walk(tree);
  return out;
}

function textOf(node: Root | Element): string {
  return node.children
    .map((child) => (child.type === 'text' ? child.value : child.type === 'element' ? textOf(child) : ''))
    .join('');
}

describe('rehype policy + sanitize pipeline', () => {
  test('unsafe.md fixture loses scripts, frames, media, styles and handlers', () => {
    const markdown = readFileSync(new URL('../../fixtures/unsafe.md', import.meta.url), 'utf8');
    const tree = render(markdown, 'unsafe.md');
    const all = elements(tree);
    const stripped = [
      'script', 'style', 'iframe', 'frame', 'frameset', 'object', 'embed', 'svg', 'math', 'form',
      'template', 'noscript', 'textarea', 'select', 'option', 'button', 'canvas', 'audio', 'video',
      'source', 'track', 'picture', 'link', 'meta', 'base',
    ];
    for (const tag of stripped) {
      expect(all.filter((element) => element.tagName === tag)).toEqual([]);
    }
    for (const element of all) {
      for (const key of Object.keys(element.properties)) {
        expect(key.startsWith('on')).toBe(false);
        expect(key).not.toBe('style');
        expect(key).not.toBe('id');
      }
    }
    const html = elements(tree, (element) => element.tagName !== 'p').length;
    expect(html).toBeGreaterThan(0);
    expect(textOf(tree)).not.toContain('window.__x');
    expect(textOf(tree)).toContain('带有 style 属性的块应当保留文字但去掉属性。');
    expect(textOf(tree)).toContain('没有 href 的链接');
    expect(textOf(tree)).toContain('原始 HTML 恶意链接');

    const anchors = all.filter((element) => element.tagName === 'a');
    expect(anchors.length).toBeGreaterThanOrEqual(4);
    for (const anchor of anchors) expect(anchor.properties.href).toBeUndefined();

    const images = all.filter((element) => element.tagName === 'img');
    expect(images).toHaveLength(1);
    expect(String(images[0].properties.src)).toMatch(/^data:image\/png;base64,/);
    expect(images[0].properties.onerror).toBeUndefined();
    expect(images[0].properties.onError).toBeUndefined();
  });

  test('image src allowlist: http(s), safe relative and strict data image only', () => {
    const markdown = [
      '![a](https://example.com/a.png)',
      '![b](http://example.com/b.png)',
      '![c](images/dot.png)',
      '![d](data:image/png;base64,iVBORw0KGgo=)',
      '![e](data:image/jpeg;base64,AAAA)',
      '![f](data:image/svg+xml;base64,PHN2Zz4=)',
      '![g](data:image/png;base64,not_base64!)',
      '![h](../../outside.png)',
      '![i](javascript:alert(1))',
      '![j](//example.com/x.png)',
      '![k](ftp://example.com/x.png)',
    ].join('\n\n');
    const images = elements(render(markdown), (element) => element.tagName === 'img');
    const byAlt = Object.fromEntries(images.map((image) => [image.properties.alt, image.properties.src]));
    expect(byAlt.a).toBe('https://example.com/a.png');
    expect(byAlt.b).toBe('http://example.com/b.png');
    expect(byAlt.c).toBe('images/dot.png');
    expect(byAlt.d).toBe('data:image/png;base64,iVBORw0KGgo=');
    expect(byAlt.e).toBe('data:image/jpeg;base64,AAAA');
    expect(byAlt.f).toBeUndefined();
    expect(byAlt.g).toBeUndefined();
    expect(byAlt.h).toBeUndefined();
    expect(byAlt.i).toBeUndefined();
    expect(byAlt.j).toBeUndefined();
    expect(byAlt.k).toBeUndefined();
  });

  test('img width/height keep only numbers and percentages', () => {
    const tree = render(
      '<img src="https://example.com/x.png" alt="x" width="100" height="50%">\n\n' +
        '<img src="https://example.com/y.png" alt="y" width="100px" height="auto">\n\n' +
        '<img src="https://example.com/z.png" alt="z" width="12.5%" height="3.25">',
    );
    const images = elements(tree, (element) => element.tagName === 'img');
    expect(images.map((image) => image.properties.width)).toEqual([100, undefined, '12.5%']);
    expect(images[0].properties.height).toBe('50%');
    expect(images[1].properties.height).toBeUndefined();
    expect(images[2].properties.height).toBe(3.25);
  });

  test('link href allowlist', () => {
    const markdown = [
      '[http](http://example.com/a?b=1#c)',
      '[https](https://example.com/)',
      '[mail](mailto:hello@example.com)',
      '[frag](#中文标题)',
      '[rel](other.md?x=1#y)',
      '[up](../root.md)',
      '[protocol-relative](//example.com/x)',
      '[backslash](images\\x.md)',
      '[escape](../../outside.md)',
      '[javascript](javascript:alert(1))',
      '[file](file:///etc/passwd)',
      '[ftp](ftp://example.com/x)',
      '[empty]()',
    ].join('\n\n');
    const anchors = elements(render(markdown), (element) => element.tagName === 'a');
    const hrefs = anchors.map((anchor) => anchor.properties.href);
    expect(hrefs[0]).toBe('http://example.com/a?b=1#c');
    expect(hrefs[1]).toBe('https://example.com/');
    expect(hrefs[2]).toBe('mailto:hello@example.com');
    // remark-rehype percent-encodes non-ASCII fragments; scrollToFragment decodes them.
    expect(hrefs[3]).toBe('#%E4%B8%AD%E6%96%87%E6%A0%87%E9%A2%98');
    expect(hrefs[4]).toBe('other.md?x=1#y');
    expect(hrefs[5]).toBe('../root.md');
    expect(hrefs.slice(6).every((href) => href === undefined)).toBe(true);
    // The anchor elements remain (rendered as plain text by the component).
    expect(anchors.length).toBe(13);
  });

  test('raw HTML link href with whitespace or control characters is removed', () => {
    const tree = render(
      '<a href=" https://example.com">a</a><a href="https://example.com/a b">b</a><a href="https://example.com/&#9;x">c</a><a href="data:text/html,x">d</a>',
    );
    const anchors = elements(tree, (element) => element.tagName === 'a');
    expect(anchors.every((anchor) => anchor.properties.href === undefined)).toBe(true);
  });

  test('inputs: non-checkboxes are removed, checkboxes normalized and disabled', () => {
    const tree = render(
      '<input type="text" value="hello">\n\n<input type="password">\n\n<input type="checkbox" checked>\n\n<input type="checkbox">\n\n<input>',
    );
    const inputs = elements(tree, (element) => element.tagName === 'input');
    expect(inputs).toHaveLength(2);
    expect(inputs[0].properties).toMatchObject({ type: 'checkbox', checked: true, disabled: true });
    expect(inputs[1].properties).toMatchObject({ type: 'checkbox', disabled: true });
    expect(inputs[1].properties.checked).toBeUndefined();
    expect(inputs[0].properties.value).toBeUndefined();
  });

  test('task lists keep their classes and disabled checkboxes', () => {
    const tree = render('- [x] done\n- [ ] todo');
    const inputs = elements(tree, (element) => element.tagName === 'input');
    expect(inputs).toHaveLength(2);
    expect(inputs[0].properties).toMatchObject({ type: 'checkbox', checked: true, disabled: true });
    expect(inputs[1].properties).toMatchObject({ type: 'checkbox', disabled: true });
    expect(inputs[1].properties.checked).toBeUndefined();
    const items = elements(tree, (element) => element.tagName === 'li');
    for (const item of items) {
      expect(item.properties.className).toEqual(['task-list-item']);
    }
    const lists = elements(tree, (element) => element.tagName === 'ul');
    expect(lists[0].properties.className).toEqual(['contains-task-list']);
  });

  test('heading ids survive without a clobber prefix; other ids, classes and styles are removed', () => {
    const tree = render(
      '<h2 id="kept" class="fancy" style="color:red">H</h2>\n\n' +
        '<div id="gone" class="fancy" style="color:red" name="n">D</div>\n\n' +
        '<a href="https://example.com" id="gone2" target="_blank" rel="noopener" download onclick="x()">L</a>\n\n' +
        '<p align="center" title="t" class="fancy">P</p>',
    );
    const [h2] = elements(tree, (element) => element.tagName === 'h2');
    expect(h2.properties).toEqual({ id: 'kept' });
    const [div] = elements(tree, (element) => element.tagName === 'div');
    expect(div.properties).toEqual({});
    const [anchor] = elements(tree, (element) => element.tagName === 'a');
    expect(anchor.properties).toEqual({ href: 'https://example.com' });
    const paragraphs = elements(tree, (element) => element.tagName === 'p');
    const p = paragraphs.find((paragraph) => textOf(paragraph) === 'P');
    expect(p?.properties).toEqual({ align: 'center', title: 't' });
  });

  test('blockquote alerts: remarkAlerts marker and raw data-alert are limited to the five kinds', () => {
    const tree = render(
      '> [!NOTE]\n> 提示内容\n\n' +
        '> [!warning]\n> 警告\n\n' +
        '> [!BOGUS]\n> 普通引用\n\n' +
        '<blockquote data-alert="tip">raw tip</blockquote>\n\n' +
        '<blockquote data-alert="evil">raw evil</blockquote>',
    );
    const quotes = elements(tree, (element) => element.tagName === 'blockquote');
    expect(quotes.map((quote) => quote.properties.dataAlert)).toEqual([
      'note',
      'warning',
      undefined,
      'tip',
      undefined,
    ]);
    expect(textOf(quotes[0]).trim()).toBe('提示内容');
    expect(textOf(quotes[1]).trim()).toBe('警告');
    expect(textOf(quotes[2]).trim()).toBe('[!BOGUS]\n普通引用');
    // dataOcAlert is not a thing here.
    expect(quotes[0].properties.dataOcAlert).toBeUndefined();
  });

  test('alert marker only on the first text node of the first paragraph; break handling', () => {
    const tree = render('> [!TIP]\n> 第一行  \n> 第二行');
    const [quote] = elements(tree, (element) => element.tagName === 'blockquote');
    expect(quote.properties.dataAlert).toBe('tip');
    const text = textOf(quote);
    expect(text).toContain('第一行');
    expect(text).toContain('第二行');
    expect(text).not.toContain('[!TIP]');
    expect(elements(quote, (element) => element.tagName === 'br')).toHaveLength(1);
  });

  test('details, code language classes and table cell attributes follow the schema', () => {
    const tree = render(
      '<details open><summary>标题</summary><p>内容</p></details>\n\n' +
        '```ts\nconst x = 1;\n```\n\n' +
        '```\nplain\n```\n\n' +
        '<code class="language-js evil">x</code>\n\n' +
        '<code class="evil">y</code>\n\n' +
        '| A | B |\n| :-: | --: |\n| 1 | 2 |\n\n' +
        '<table><tr><td colspan="2" rowspan="3" align="center">c</td></tr></table>',
    );
    const [details] = elements(tree, (element) => element.tagName === 'details');
    expect(details.properties).toEqual({ open: true });
    expect(elements(details, (element) => element.tagName === 'summary')).toHaveLength(1);
    expect(elements(details, (element) => element.tagName === 'p')).toHaveLength(1);

    const codes = elements(tree, (element) => element.tagName === 'code');
    expect(codes[0].properties.className).toEqual(['language-ts']);
    expect(codes[1].properties.className).toBeUndefined();
    // Only allowed class tokens survive; invalid tokens are dropped.
    expect(codes[2].properties.className).toEqual(['language-js']);
    expect(codes[3].properties.className ?? []).toEqual([]);

    const headers = elements(tree, (element) => element.tagName === 'th');
    expect(headers.map((cell) => cell.properties.align)).toEqual(['center', 'right']);

    const cells = elements(tree, (element) => element.tagName === 'td' && element.properties.colSpan !== undefined);
    expect(cells[0].properties).toMatchObject({ colSpan: 2, rowSpan: 3, align: 'center' });
  });

  test('protocol and script-like raw html is reduced to its allowed children', () => {
    const tree = render('<custom-tag><b>kept</b></custom-tag>\n\n<form><input type="checkbox">inside form</form>\n\n<template><b>TEMPLATE_TEXT</b></template>');
    expect(textOf(tree)).toContain('kept');
    expect(textOf(tree)).not.toContain('inside form');
    expect(textOf(tree)).not.toContain('TEMPLATE_TEXT');
    const bold = elements(tree, (element) => element.tagName === 'b');
    expect(bold).toHaveLength(1);
  });
});
