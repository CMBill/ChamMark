// Derived from OpenChamber (https://github.com/openchamber/openchamber)
// Copyright (c) 2025 Bohdan Triapitsyn — MIT License, see THIRD_PARTY_NOTICES.md.
import { cjk } from '@streamdown/cjk';
import { createMathPlugin } from '@streamdown/math';
import { defaultRemarkPlugins, type CjkPlugin, type MathPlugin } from 'streamdown';
import type { Blockquote, Root, RootContent } from 'mdast';
import type { Element, Properties, Root as HastRoot, RootContent as HastRootContent } from 'hast';
import type { Plugin, Pluggable } from 'unified';

export const MARKDOWN_ALERT_KINDS = ['note', 'tip', 'important', 'warning', 'caution'] as const;
export type MarkdownAlertKind = (typeof MARKDOWN_ALERT_KINDS)[number];

export const markdownAlertKind = (value: Properties[string]): MarkdownAlertKind | null =>
  MARKDOWN_ALERT_KINDS.find((kind) => kind === value) ?? null;

/** GitHub-style alerts: `> [!NOTE]` and friends on the first line of a blockquote. */
const marker = /^\[!(note|tip|important|warning|caution)\][\t ]*(?:\r?\n|$)/i;

function toAlert(quote: Blockquote): void {
  const first = quote.children[0];
  if (first?.type !== 'paragraph') return;
  const text = first.children[0];
  if (text?.type !== 'text') return;
  const match = marker.exec(text.value);
  const kind = markdownAlertKind(match?.[1].toLowerCase());
  if (!match || !kind) return;
  text.value = text.value.slice(match[0].length);
  if (!text.value) first.children.shift();
  const next = first.children[0];
  if (next?.type === 'break') first.children.shift();
  if (first.children.length === 0) quote.children.shift();
  quote.data = { ...quote.data, hProperties: { ...quote.data?.hProperties, dataAlert: kind } };
}

export function remarkAlerts() {
  return (tree: Root) => {
    const walk = (node: Root | RootContent): void => {
      if (node.type === 'blockquote') toAlert(node);
      if ('children' in node) for (const child of node.children) walk(child);
    };
    walk(tree);
  };
}

type MarkdownSourceNode = {
  type: string;
  value?: string;
  position?: { start?: { offset?: number }; end?: { offset?: number } };
  children?: MarkdownSourceNode[];
  [key: string]: unknown;
};

const isDoubleDollarInlineMath = (node: MarkdownSourceNode, source: string): boolean => {
  if (node.type !== 'inlineMath') return false;
  const start = node.position?.start?.offset;
  const end = node.position?.end?.offset;
  if (start === undefined || end === undefined) return false;
  const raw = source.slice(start, end);
  return raw.startsWith('$$') && raw.endsWith('$$');
};

const displayMathNode = (node: MarkdownSourceNode): MarkdownSourceNode => {
  const value = node.value ?? '';
  return {
    type: 'math',
    meta: null,
    value,
    position: node.position,
    data: {
      hName: 'pre',
      hChildren: [
        {
          type: 'element',
          tagName: 'code',
          properties: { className: ['language-math', 'math-display'] },
          children: [{ type: 'text', value }],
        },
      ],
    },
  };
};

const trimParagraphContent = (nodes: MarkdownSourceNode[]): MarkdownSourceNode[] => {
  const result = [...nodes];
  while (result.length > 0 && result[0].type === 'text') {
    const value = (result[0].value ?? '').replace(/^\s+/, '');
    if (value) {
      result[0] = { ...result[0], value };
      break;
    }
    result.shift();
  }
  while (result.length > 0) {
    const last = result[result.length - 1];
    if (last.type !== 'text') break;
    const value = (last.value ?? '').replace(/\s+$/, '');
    if (value) {
      result[result.length - 1] = { ...last, value };
      break;
    }
    result.pop();
  }
  while (result.length > 0 && result[0].type === 'break') result.shift();
  while (result.length > 0 && result[result.length - 1].type === 'break') result.pop();
  return result;
};

const promoteDisplayMathInParagraph = (paragraph: MarkdownSourceNode, source: string): MarkdownSourceNode[] | null => {
  const children = paragraph.children ?? [];
  if (!children.some((child) => isDoubleDollarInlineMath(child, source))) return null;
  const output: MarkdownSourceNode[] = [];
  let buffer: MarkdownSourceNode[] = [];
  const flush = () => {
    const trimmed = trimParagraphContent(buffer);
    if (trimmed.length > 0) output.push({ ...paragraph, children: trimmed });
    buffer = [];
  };
  for (const child of children) {
    if (isDoubleDollarInlineMath(child, source)) {
      flush();
      output.push(displayMathNode(child));
    } else {
      buffer.push(child);
    }
  }
  flush();
  return output;
};

function promoteDisplayMath(node: MarkdownSourceNode, source: string): void {
  if (!Array.isArray(node.children)) return;
  const next: MarkdownSourceNode[] = [];
  for (const child of node.children) {
    if (child.type === 'paragraph') {
      const replacement = promoteDisplayMathInParagraph(child, source);
      if (replacement) {
        next.push(...replacement);
        continue;
      }
    }
    promoteDisplayMath(child, source);
    next.push(child);
  }
  node.children = next;
}

/** Only single-dollar pairs stay inline; double-dollar pairs become display math blocks. */
export function remarkDisplayMath() {
  return (tree: Root, file: { value?: unknown }) => {
    const source = typeof file.value === 'string' ? file.value : '';
    if (!source) return;
    promoteDisplayMath(tree as unknown as MarkdownSourceNode, source);
  };
}

// Both micromark extensions (GFM and CJK) merge strikethrough registrations, so
// both must disable single tildes.
export const strictTildes = { singleTilde: false } as const;
const gfmEntry = defaultRemarkPlugins.gfm as unknown as [Plugin, Record<string, unknown>];
export const remarkPluginsWithoutSingleTilde: Pluggable[] = [
  [gfmEntry[0], strictTildes],
  ...Object.values(defaultRemarkPlugins).filter((plugin) => plugin !== defaultRemarkPlugins.gfm),
];

// The pinned CJK plugin appends a GFM-friendly strikethrough plugin last; wrap it
// so it also disables single tildes.
const cjkStrikethrough = cjk.remarkPluginsAfter.at(-1) as Plugin;
export const markdownCjk: CjkPlugin = {
  ...cjk,
  remarkPluginsAfter: [...cjk.remarkPluginsAfter.slice(0, -1), [cjkStrikethrough, strictTildes]],
};

const hasElementClass = (element: Element, name: string): boolean => {
  const className = element.properties.className;
  return Array.isArray(className)
    ? className.some((value) => String(value) === name)
    : className === name;
};

const hastText = (node: HastRootContent): string => {
  if (node.type === 'text') return node.value;
  if (node.type === 'element') return node.children.map((child) => hastText(child as HastRootContent)).join('');
  return '';
};

const isDisplayMathPre = (element: Element): boolean =>
  element.tagName === 'pre' &&
  element.children.some(
    (child) =>
      child.type === 'element' &&
      child.tagName === 'code' &&
      hasElementClass(child, 'language-math'),
  );

const wrapDisplayMath = (node: HastRoot | Element): void => {
  if (!('children' in node) || !Array.isArray(node.children)) return;
  const next: HastRootContent[] = [];
  for (const child of node.children as HastRootContent[]) {
    if (child.type === 'element' && isDisplayMathPre(child)) {
      const source = hastText(child).trim();
      next.push({
        type: 'element',
        tagName: 'div',
        properties: { className: ['md-math-block'], 'data-math-source': source },
        children: [child],
      });
      continue;
    }
    if (child.type === 'element') wrapDisplayMath(child);
    next.push(child);
  }
  node.children = next as never;
};

/**
 * Wrap display math (`pre > code.language-math`) in a container carrying its
 * TeX source so the preview can render a copy button. Runs after sanitizing
 * and before the KaTeX rehype plugin replaces the code block.
 */
export function rehypeDisplayMathBlock() {
  return (tree: HastRoot) => {
    wrapDisplayMath(tree);
  };
}

// Single `$x$` is inline math; `$$…$$` is promoted to display math by remarkDisplayMath.
export const math: MathPlugin = createMathPlugin({ singleDollarTextMath: true });

export const markdownRemarkPlugins: Pluggable[] = [
  ...remarkPluginsWithoutSingleTilde,
  remarkAlerts,
  remarkDisplayMath,
];
