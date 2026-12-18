import React from 'react';
import { Streamdown, defaultRehypePlugins, type StreamdownProps } from 'streamdown';
import rehypeSanitize from 'rehype-sanitize';
import { splitFrontmatter, type Frontmatter, type FrontmatterValue } from './frontmatter';
import { markdownCjk, markdownRemarkPlugins, math, rehypeDisplayMathBlock } from './plugins';
import { rehypeMarkdownPolicy } from './policy';
import { markdownSchema } from './schema';
import { LinkActionsContext, markdownComponents, type LinkActions } from './components';
import { MarkdownWindow, MarkdownWindowContext } from './window';
import { WindowedBlock } from './WindowedBlock';

type MarkdownViewProps = {
  content: string;
  filePath: string;
  blockWindow: MarkdownWindow;
  actions: LinkActions;
};

function FrontmatterPropertyValue({ value }: { value: FrontmatterValue }) {
  if (value.kind === 'list') {
    return (
      <span className="md-frontmatter-list">
        {value.items.map((item, index) => (
          <span key={index} dir="auto" className="md-frontmatter-tag">
            {item}
          </span>
        ))}
      </span>
    );
  }
  if (value.kind === 'code') {
    return (
      <pre dir="ltr" className="md-frontmatter-code">
        {value.text}
      </pre>
    );
  }
  return (
    <span dir="auto" className="md-frontmatter-text">
      {value.text}
    </span>
  );
}

export function FrontmatterView({ frontmatter }: { frontmatter: Frontmatter }) {
  if (frontmatter.kind === 'raw') {
    return (
      <pre dir="ltr" className="md-frontmatter-raw">
        {frontmatter.text}
      </pre>
    );
  }
  return (
    <dl className="md-frontmatter">
      {frontmatter.properties.map(({ key, value }, index) => (
        <div key={index} className="md-frontmatter-row">
          <dt dir="auto">{key}</dt>
          <dd>
            <FrontmatterPropertyValue value={value} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

const linkSafety = { enabled: false };
const streamdownPlugins = { math, cjk: markdownCjk };

export function MarkdownView({ content, filePath, blockWindow, actions }: MarkdownViewProps) {
  const containerRef = React.useRef<HTMLDivElement>(null);
  const parsed = React.useMemo(() => splitFrontmatter(content), [content]);
  const rehypePlugins = React.useMemo<NonNullable<StreamdownProps['rehypePlugins']>>(
    () => [
      defaultRehypePlugins.raw,
      [rehypeMarkdownPolicy, { filePath }],
      [rehypeSanitize, markdownSchema],
      rehypeDisplayMathBlock,
    ],
    [filePath],
  );

  React.useLayoutEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    blockWindow.attach(element);
    return () => blockWindow.detach();
  }, [blockWindow]);

  React.useLayoutEffect(() => {
    blockWindow.update();
  }, [blockWindow, parsed.body]);

  return (
    <div ref={containerRef} data-markdown-content="" className="markdown-content">
      {parsed.frontmatter && <FrontmatterView frontmatter={parsed.frontmatter} />}
      <LinkActionsContext.Provider value={actions}>
        <MarkdownWindowContext.Provider value={blockWindow}>
          <Streamdown
            mode="streaming"
            plugins={streamdownPlugins}
            remarkPlugins={markdownRemarkPlugins}
            rehypePlugins={rehypePlugins}
            components={markdownComponents}
            BlockComponent={WindowedBlock}
            animated={false}
            isAnimating={false}
            parseIncompleteMarkdown={false}
            controls={false}
            lineNumbers={false}
            tableMaxHeight={0}
            codeBlockMaxHeight={0}
            linkSafety={linkSafety}
            normalizeHtmlIndentation={false}
            data-md-streamdown=""
            className="md-streamdown"
          >
            {parsed.body}
          </Streamdown>
        </MarkdownWindowContext.Provider>
      </LinkActionsContext.Provider>
    </div>
  );
}
