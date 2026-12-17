// Derived from OpenChamber (https://github.com/openchamber/openchamber)
// Copyright (c) 2025 Bohdan Triapitsyn — MIT License, see THIRD_PARTY_NOTICES.md.
import { cjk } from '@streamdown/cjk';
import { createMathPlugin } from '@streamdown/math';
import { defaultRemarkPlugins, type CjkPlugin, type MathPlugin } from 'streamdown';
import type { Blockquote, Root, RootContent } from 'mdast';
import type { Properties } from 'hast';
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

// Only `$$…$$` is math; `$x$` stays plain text.
export const math: MathPlugin = createMathPlugin({ singleDollarTextMath: false });

export const markdownRemarkPlugins: Pluggable[] = [...remarkPluginsWithoutSingleTilde, remarkAlerts];
