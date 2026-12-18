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
import { math, rehypeDisplayMathBlock, remarkAlerts, remarkDisplayMath } from './plugins';

function render(markdown: string): Root {
  const processor = unified()
    .use(remarkParse)
    .use(remarkGfm, { singleTilde: false })
    .use(remarkAlerts)
    .use(remarkDisplayMath)
    .use([math.remarkPlugin as never])
    .use(remarkRehype, { allowDangerousHtml: true })
    .use(defaultRehypePlugins.raw as never)
    .use(rehypeMarkdownPolicy, { filePath: 'short/article.md' })
    .use(rehypeSanitize, markdownSchema)
    .use(rehypeDisplayMathBlock)
    .use([math.rehypePlugin as never]);
  return processor.runSync(processor.parse(markdown), markdown) as Root;
}

function elements(tree: Root | Element, predicate: (element: Element) => boolean): Element[] {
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

function hasClass(node: Element, name: string): boolean {
  const className = node.properties.className;
  return Array.isArray(className) && className.includes(name);
}

const katexNodes = (tree: Root): Element[] => elements(tree, (element) => hasClass(element, 'katex'));
const annotations = (tree: Root): string[] =>
  elements(tree, (element) => element.tagName === 'annotation').map(textOf);

describe('math plugin', () => {
  test('renders single-dollar inline math with KaTeX', () => {
    const tree = render('行内公式 $x$ 与 $a^2 + b^2 = c^2$ 都在段落中。');
    expect(katexNodes(tree)).toHaveLength(2);
    expect(elements(tree, (element) => hasClass(element, 'katex-display'))).toHaveLength(0);
    expect(annotations(tree)).toEqual(['x', 'a^2 + b^2 = c^2']);
  });

  test('renders paragraph double-dollar math as display math', () => {
    const tree = render(
      '段落中的 $$E = mc^2$$ 公式。\n\n$$\n\\int_0^1 x^2 \\, dx = \\frac{1}{3}\n$$',
    );
    expect(katexNodes(tree)).toHaveLength(2);
    expect(elements(tree, (element) => hasClass(element, 'katex-display'))).toHaveLength(2);
    expect(annotations(tree)).toEqual(['E = mc^2', '\\int_0^1 x^2 \\, dx = \\frac{1}{3}']);
    const paragraphs = elements(tree, (element) => element.tagName === 'p');
    expect(paragraphs.map(textOf)).toEqual(['段落中的', '公式。']);
  });

  test('splits paragraphs around multiple display formulas and keeps single-dollar inline', () => {
    const tree = render('前 $x$ 中 $$a^2$$ 与 $$b^2$$ 后。');
    expect(katexNodes(tree)).toHaveLength(3);
    expect(elements(tree, (element) => hasClass(element, 'katex-display'))).toHaveLength(2);
    expect(annotations(tree)).toEqual(['x', 'a^2', 'b^2']);
    expect(elements(tree, (element) => element.tagName === 'p')).toHaveLength(3);
  });

  test('promotes double-dollar math inside blockquotes and list items', () => {
    const tree = render('> $$E = mc^2$$\n\n- $$x^2$$');
    expect(katexNodes(tree)).toHaveLength(2);
    expect(elements(tree, (element) => hasClass(element, 'katex-display'))).toHaveLength(2);
    expect(annotations(tree)).toEqual(['E = mc^2', 'x^2']);
  });

  test('wraps display math with its TeX source while leaving inline math unwrapped', () => {
    const tree = render(
      '前文\n\n$$\n\\begin{aligned}\na &= b \\\\\nc &= d\n\\end{aligned}\n$$\n\n段落中的 $$E = mc^2$$ 公式，行内 $x$。',
    );
    const blocks = elements(tree, (element) => hasClass(element, 'md-math-block'));
    expect(blocks).toHaveLength(2);
    expect(blocks.map((block) => block.properties['data-math-source'])).toEqual([
      '\\begin{aligned}\na &= b \\\\\nc &= d\n\\end{aligned}',
      'E = mc^2',
    ]);
    expect(blocks.every((block) => elements(block, (element) => hasClass(element, 'katex-display')).length === 1)).toBe(true);
    expect(katexNodes(tree)).toHaveLength(3);
  });

  test('renders inline math in headings, lists and tables', () => {
    const tree = render(
      '## 公式 $x^2$\n\n- 列表 $y$\n\n| 列 |\n| --- |\n| $z$ |',
    );
    expect(katexNodes(tree)).toHaveLength(3);
    expect(annotations(tree)).toEqual(['x^2', 'y', 'z']);
  });

  test('does not parse dollars in code or escaped dollars', () => {
    const tree = render(
      '行内代码 `$x$`，转义 \\$y\\$，还有未闭合的 $5 保持。\n\n```md\n$z$\n```\n\n    $w$',
    );
    expect(katexNodes(tree)).toHaveLength(0);
    const code = elements(tree, (element) => element.tagName === 'code').map(textOf);
    expect(code).toContain('$x$');
    expect(code.some((value) => value.includes('$z$'))).toBe(true);
    expect(textOf(tree)).toContain('$y$');
    expect(textOf(tree)).toContain('$5 保持');
  });

  test('reports invalid formulas through KaTeX error output without throwing', () => {
    let tree: Root | undefined;
    expect(() => {
      tree = render('坏公式 $\\frac{$ 结束');
    }).not.toThrow();
    const result = tree!;
    expect(
      elements(result, (element) => hasClass(element, 'katex-error')).length > 0 ||
        textOf(result).includes('\\frac{'),
    ).toBe(true);
  });
});
