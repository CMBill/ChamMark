import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, test } from 'vitest';
import { Streamdown, defaultRehypePlugins } from 'streamdown';
import rehypeSanitize from 'rehype-sanitize';
import { markdownComponents } from './components';
import { markdownCjk, markdownRemarkPlugins, math, rehypeDisplayMathBlock } from './plugins';
import { rehypeMarkdownPolicy } from './policy';
import { markdownSchema } from './schema';

function render(markdown: string, components = markdownComponents): string {
  return renderToStaticMarkup(
    React.createElement(
      Streamdown,
      {
        mode: 'streaming',
        plugins: { math, cjk: markdownCjk },
        remarkPlugins: markdownRemarkPlugins,
        rehypePlugins: [
          defaultRehypePlugins.raw,
          [rehypeMarkdownPolicy, { filePath: 'short/article.md' }],
          [rehypeSanitize, markdownSchema],
          rehypeDisplayMathBlock,
        ],
        components,
        animated: false,
        isAnimating: false,
        parseIncompleteMarkdown: false,
        controls: false,
        lineNumbers: false,
        tableMaxHeight: 0,
        codeBlockMaxHeight: 0,
        linkSafety: { enabled: false },
        normalizeHtmlIndentation: false,
      },
      markdown,
    ),
  );
}

type ProbeDivProps = {
  children?: React.ReactNode;
  className?: string;
  node?: { properties?: Record<string, unknown> };
};

function ProbeDiv({ children, className, node }: ProbeDivProps) {
  return React.createElement(
    'div',
    {
      'data-probe-class': className,
      'data-probe-source': node?.properties?.['data-math-source'],
    },
    children,
  );
}

describe('math copy integration', () => {
  test('renders copy buttons above both paragraph and fenced display math', () => {
    const html = render('段落中的 $$E = mc^2$$ 公式。\n\n$$\n\\int_0^1 x^2 \\, dx\n$$');
    expect(html).toContain('md-math-block');
    expect(html.match(/aria-label="复制公式"/g)).toHaveLength(2);
  });

  test('passes the TeX source to the display math wrapper', () => {
    const html = render('段落中的 $$E = mc^2$$ 公式。', {
      ...markdownComponents,
      div: ProbeDiv,
    } as never);
    expect(html).toContain('data-probe-class="md-math-block"');
    expect(html).toContain('data-probe-source="E = mc^2"');
  });
});
