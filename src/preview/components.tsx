import React from 'react';
import type { HighlightResult } from '@streamdown/code';
import type { Components } from 'streamdown';
import { isTauriRuntime, openExternalUrl } from '../desktop/tauri';
import { MARKDOWN_EXTENSION_PATTERN } from '../files/directory';
import { basenameOf, resolveFromFile } from '../files/paths';
import { AssetStoreContext } from './assets';
import { readCodeBlock } from './codeText';
import { renderHighlightedLine } from './codeTokens';
import { CopyButton } from './CopyButton';
import { tableToMarkdown } from './tableText';
import { useCodeHighlight } from './useCodeHighlight';
import { WrapToggleButton } from './WrapToggleButton';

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

function highlightedCodeLines(result: HighlightResult): React.ReactNode {
  return result.tokens.map((line, lineIndex) => (
    <span key={lineIndex} className="md-code-line">
      {renderHighlightedLine(line)}
    </span>
  ));
}

function MarkdownPre({ children }: AnyProps) {
  const { language, code } = readCodeBlock(children);
  const highlighted = useCodeHighlight(language, code);
  const actions = React.useContext(LinkActionsContext);
  const [wrapped, setWrapped] = React.useState(false);
  return (
    <div
      className="md-code-block"
      data-language={language}
      data-wrap={wrapped ? 'true' : undefined}
    >
      <div className="md-code-header">
        <span className="md-code-lang">{language}</span>
        <div className="md-block-actions">
          <WrapToggleButton
            wrapped={wrapped}
            onToggle={() => setWrapped((value) => !value)}
            label="代码"
          />
          <CopyButton
            getText={() => code}
            label="复制代码"
            failureMessage="无法复制代码"
            onFailure={actions.showNotice}
          />
        </div>
      </div>
      <pre>
        <code>{highlighted ? highlightedCodeLines(highlighted) : code}</code>
      </pre>
    </div>
  );
}

function MarkdownStrong({ children, node: _node, ...rest }: AnyProps) {
  return <strong {...rest}>{children}</strong>;
}

function MarkdownDiv({ children, className, node, ...rest }: AnyProps) {
  const actions = React.useContext(LinkActionsContext);
  if (className === 'md-math-block') {
    const source = node?.properties?.['data-math-source'];
    const mathSource = typeof source === 'string' ? source : '';
    return (
      <div className="md-math-block">
        {children}
        <CopyButton
          getText={() => mathSource}
          label="复制公式"
          failureMessage="无法复制公式"
          onFailure={actions.showNotice}
        />
      </div>
    );
  }
  return (
    <div className={className} {...rest}>
      {children}
    </div>
  );
}

function MarkdownTable({ children, node: _node, ...rest }: AnyProps) {
  const tableRef = React.useRef<HTMLTableElement | null>(null);
  const actions = React.useContext(LinkActionsContext);
  const [wrapped, setWrapped] = React.useState(false);
  return (
    <div className="md-table-block" data-wrap={wrapped ? 'true' : undefined}>
      <div className="md-table-toolbar">
        <div className="md-block-actions">
          <WrapToggleButton
            wrapped={wrapped}
            onToggle={() => setWrapped((value) => !value)}
            label="表格"
          />
          <CopyButton
            getText={() => (tableRef.current ? tableToMarkdown(tableRef.current) : '')}
            label="复制表格"
            failureMessage="无法复制表格"
            onFailure={actions.showNotice}
          />
        </div>
      </div>
      <div className="md-table-scroll">
        <table {...rest} ref={tableRef}>
          {children}
        </table>
      </div>
    </div>
  );
}

const ALERT_TITLES = {
  note: 'Note',
  tip: 'Tip',
  important: 'Important',
  warning: 'Warning',
  caution: 'Caution',
} as const;

type AlertKind = keyof typeof ALERT_TITLES;

const ALERT_ICON_PATHS: Record<AlertKind, string> = {
  note: 'M0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8Zm8-6.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM6.5 7.75A.75.75 0 0 1 7.25 7h1a.75.75 0 0 1 .75.75v2.75h.25a.75.75 0 0 1 0 1.5h-2a.75.75 0 0 1 0-1.5h.25v-2h-.25a.75.75 0 0 1-.75-.75ZM8 6a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z',
  tip: 'M8 1.5c-2.363 0-4 1.69-4 3.75 0 .984.424 1.625.984 2.304l.214.253c.223.264.47.556.673.848.284.411.537.896.621 1.49a.75.75 0 0 1-1.484.211c-.04-.282-.163-.547-.37-.847a8.456 8.456 0 0 0-.542-.68c-.084-.1-.173-.205-.268-.32C3.201 7.75 2.5 6.766 2.5 5.25 2.5 2.31 4.863 0 8 0s5.5 2.31 5.5 5.25c0 1.516-.701 2.5-1.328 3.259-.095.115-.184.22-.268.319-.207.245-.383.453-.541.681-.208.3-.33.565-.37.847a.751.751 0 0 1-1.485-.212c.084-.593.337-1.078.621-1.489.203-.292.45-.584.673-.848.075-.088.147-.173.213-.253.561-.679.985-1.32.985-2.304 0-2.06-1.637-3.75-4-3.75ZM5.75 12h4.5a.75.75 0 0 1 0 1.5h-4.5a.75.75 0 0 1 0-1.5ZM6 15.25a.75.75 0 0 1 .75-.75h2.5a.75.75 0 0 1 0 1.5h-2.5a.75.75 0 0 1-.75-.75Z',
  important: 'M0 1.75C0 .784.784 0 1.75 0h12.5C15.216 0 16 .784 16 1.75v9.5A1.75 1.75 0 0 1 14.25 13H8.06l-2.573 2.573A1.458 1.458 0 0 1 3 14.543V13H1.75A1.75 1.75 0 0 1 0 11.25Zm1.75-.25a.25.25 0 0 0-.25.25v9.5c0 .138.112.25.25.25h2a.75.75 0 0 1 .75.75v2.19l2.72-2.72a.749.749 0 0 1 .53-.22h6.5a.25.25 0 0 0 .25-.25v-9.5a.25.25 0 0 0-.25-.25Zm7 2.25v2.5a.75.75 0 0 1-1.5 0v-2.5a.75.75 0 0 1 1.5 0ZM9 9a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z',
  warning: 'M6.457 1.047c.659-1.234 2.427-1.234 3.086 0l6.082 11.378A1.75 1.75 0 0 1 14.082 15H1.918a1.75 1.75 0 0 1-1.543-2.575Zm1.763.707a.25.25 0 0 0-.44 0L1.698 13.132a.25.25 0 0 0 .22.368h12.164a.25.25 0 0 0 .22-.368Zm.53 3.996v2.5a.75.75 0 0 1-1.5 0v-2.5a.75.75 0 0 1 1.5 0ZM9 11a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z',
  caution: 'M4.47.22A.749.749 0 0 1 5 0h6c.199 0 .389.079.53.22l4.25 4.25c.141.14.22.331.22.53v6a.749.749 0 0 1-.22.53l-4.25 4.25A.749.749 0 0 1 11 16H5a.749.749 0 0 1-.53-.22L.22 11.53A.749.749 0 0 1 0 11V5c0-.199.079-.389.22-.53Zm.84 1.28L1.5 5.31v5.38l3.81 3.81h5.38l3.81-3.81V5.31L10.69 1.5ZM8 4a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 8 4Zm0 8a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z',
};

function alertKind(value: unknown): AlertKind | null {
  return typeof value === 'string' && value in ALERT_TITLES ? (value as AlertKind) : null;
}

function AlertTitle({ kind }: { kind: AlertKind }) {
  return (
    <div className="md-alert-title">
      <svg
        className="md-alert-icon"
        viewBox="0 0 16 16"
        width="16"
        height="16"
        aria-hidden="true"
        focusable="false"
      >
        <path d={ALERT_ICON_PATHS[kind]} />
      </svg>
      <span>{ALERT_TITLES[kind]}</span>
    </div>
  );
}

function MarkdownBlockquote({ children, node: _node, ...rest }: AnyProps) {
  const alertValue = rest['data-alert'] ?? rest.dataAlert;
  const {
    'data-alert': _dataAlert,
    dataAlert: _dataAlertCamel,
    ...others
  } = rest as Record<string, unknown>;
  const alert = alertKind(alertValue);
  return (
    <blockquote {...others} data-alert={alert ?? undefined}>
      {alert && <AlertTitle kind={alert} />}
      {children}
    </blockquote>
  );
}

export const markdownComponents = {
  a: MarkdownLink,
  img: MarkdownImage,
  code: MarkdownCode,
  pre: MarkdownPre,
  strong: MarkdownStrong,
  div: MarkdownDiv,
  table: MarkdownTable,
  blockquote: MarkdownBlockquote,
} as unknown as Components;
