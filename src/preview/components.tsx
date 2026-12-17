import React from 'react';
import type { HighlightResult } from '@streamdown/code';
import type { Components } from 'streamdown';
import { isTauriRuntime, openExternalUrl } from '../desktop/tauri';
import { MARKDOWN_EXTENSION_PATTERN } from '../files/directory';
import { basenameOf, resolveFromFile } from '../files/paths';
import { AssetStoreContext } from './assets';
import { readCodeBlock } from './codeText';
import { useCodeHighlight } from './useCodeHighlight';

export type LinkActions = {
  filePath: string;
  openFile: (path: string) => void;
  showNotice: (message: string) => void;
  scrollToFragment: (fragment: string) => void;
};

export const LinkActionsContext = React.createContext<LinkActions>({
  filePath: '',
  openFile: () => {},
  showNotice: () => {},
  scrollToFragment: () => {},
});

const HTTP_URL = /^https?:\/\//i;
const MAILTO_URL = /^mailto:/i;
const DATA_IMAGE = /^data:image\//i;

type AnyProps = Record<string, any>;

function MarkdownLink({ href, title, children }: AnyProps) {
  const actions = React.useContext(LinkActionsContext);
  const desktop = isTauriRuntime();
  if (typeof href !== 'string' || href.length === 0) {
    return <span className="md-link-text">{children}</span>;
  }
  const openInSystem = (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    void openExternalUrl(href).catch(() => actions.showNotice('无法打开链接'));
  };
  if (HTTP_URL.test(href)) {
    if (desktop) {
      return (
        <a href={href} title={title} onClick={openInSystem} onAuxClick={(event) => event.preventDefault()}>
          {children}
        </a>
      );
    }
    return (
      <a href={href} title={title} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  }
  if (MAILTO_URL.test(href)) {
    if (desktop) {
      return (
        <a href={href} title={title} onClick={openInSystem} onAuxClick={(event) => event.preventDefault()}>
          {children}
        </a>
      );
    }
    return (
      <a href={href} title={title}>
        {children}
      </a>
    );
  }
  const isFragment = href.startsWith('#');
  const handleClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (isFragment) {
      actions.scrollToFragment(href.slice(1));
      return;
    }
    const target = resolveFromFile(actions.filePath, href);
    if (!target || !MARKDOWN_EXTENSION_PATTERN.test(target)) {
      actions.showNotice('只能打开目录内的 Markdown 文件');
      return;
    }
    actions.openFile(target);
  };
  return (
    <a
      href={href}
      title={title}
      onClick={handleClick}
      onAuxClick={(event) => event.preventDefault()}
    >
      {children}
    </a>
  );
}

function fileNameFromRaw(raw: string): string {
  const cut = raw.search(/[?#]/);
  const path = cut === -1 ? raw : raw.slice(0, cut);
  try {
    const decoded = decodeURIComponent(path);
    return decoded.split('/').filter(Boolean).pop() ?? decoded;
  } catch {
    return path.split('/').filter(Boolean).pop() ?? path;
  }
}

const noopSubscribe = () => () => {};

function RelativeImage({ src, alt, title, width, height }: AnyProps & { src: string }) {
  const store = React.useContext(AssetStoreContext);
  const normalized = store ? store.normalize(src) : null;
  const entry = React.useSyncExternalStore(
    store?.subscribe ?? noopSubscribe,
    () => (store && normalized ? store.get(normalized) : undefined),
  );
  const pendingRef = React.useRef<HTMLSpanElement | null>(null);
  const shouldObserve = Boolean(store && normalized && !entry);

  React.useEffect(() => {
    const element = pendingRef.current;
    if (!shouldObserve || !store || !normalized || !element) return;
    return store.observe(element, normalized);
  }, [store, normalized, shouldObserve]);

  if (!normalized) {
    return (
      <span data-asset-state="failed">
        {fileNameFromRaw(src)} · 图片无法加载
      </span>
    );
  }
  if (entry?.status === 'loaded') {
    return (
      <img
        src={entry.url}
        alt={alt ?? ''}
        title={title}
        width={width}
        height={height}
        data-asset-state="loaded"
      />
    );
  }
  if (entry?.status === 'failed') {
    return (
      <span data-asset-state="failed">
        {basenameOf(normalized)} · 图片无法加载
      </span>
    );
  }
  return (
    <span ref={pendingRef} data-asset-state="pending" className="md-asset-pending">
      {alt ?? ''}
    </span>
  );
}

function MarkdownImage({ src, alt, title, width, height }: AnyProps) {
  if (typeof src !== 'string' || src.length === 0) {
    return alt ? <span className="md-asset-alt">{alt}</span> : null;
  }
  if (HTTP_URL.test(src) || DATA_IMAGE.test(src)) {
    return <img src={src} alt={alt ?? ''} title={title} width={width} height={height} />;
  }
  return <RelativeImage src={src} alt={alt} title={title} width={width} height={height} />;
}

function MarkdownCode({ children, className, title }: AnyProps) {
  return (
    <code className={className} title={title}>
      {children}
    </code>
  );
}

type CodeToken = HighlightResult['tokens'][number][number];

function codeTokenStyle(token: CodeToken): React.CSSProperties | undefined {
  const light = token.htmlStyle?.color ?? token.color;
  const dark = token.htmlStyle?.['--shiki-dark'] ?? light;
  const variables: Record<string, string> = {};
  if (light) variables['--md-code-token-light'] = light;
  if (dark) variables['--md-code-token-dark'] = dark;
  return Object.keys(variables).length > 0 ? (variables as React.CSSProperties) : undefined;
}

function highlightedCodeLines(result: HighlightResult): React.ReactNode {
  return result.tokens.map((line, lineIndex) => {
    const hasContent = line.some((token) => token.content.length > 0);
    return (
      <span key={lineIndex} className="md-code-line">
        {hasContent
          ? line.map((token, tokenIndex) => (
            <span key={tokenIndex} className="md-code-token" style={codeTokenStyle(token)}>
              {token.content}
            </span>
          ))
          : '\n'}
      </span>
    );
  });
}

function MarkdownPre({ children }: AnyProps) {
  const { language, code } = readCodeBlock(children);
  const highlighted = useCodeHighlight(language, code);
  return (
    <div className="md-code-block" data-language={language}>
      <span className="md-code-lang">{language}</span>
      <pre>
        <code>{highlighted ? highlightedCodeLines(highlighted) : code}</code>
      </pre>
    </div>
  );
}

function MarkdownTable({ children, node: _node, ...rest }: AnyProps) {
  return (
    <div className="md-table-scroll">
      <table {...rest}>{children}</table>
    </div>
  );
}

function MarkdownBlockquote({ children, node: _node, ...rest }: AnyProps) {
  const alert = (rest as Record<string, unknown>)['data-alert'] ?? rest.dataAlert;
  const { dataAlert: _dataAlert, ...others } = rest as Record<string, unknown>;
  return (
    <blockquote {...others} data-alert={typeof alert === 'string' ? alert : undefined}>
      {children}
    </blockquote>
  );
}

export const markdownComponents = {
  a: MarkdownLink,
  img: MarkdownImage,
  code: MarkdownCode,
  pre: MarkdownPre,
  table: MarkdownTable,
  blockquote: MarkdownBlockquote,
} as unknown as Components;
