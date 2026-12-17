import type { Element, ElementContent, Root } from 'hast';
import { resolveFromFile } from '../files/paths';

export type MarkdownPolicyOptions = { filePath?: string };

const DATA_IMAGE_PATTERN =
  /^data:image\/(?:png|jpeg|gif|webp);base64,(?:[a-z\d+/]{4})*(?:[a-z\d+/]{2}==|[a-z\d+/]{3}=)?$/i;
const HTTP_PATTERN = /^https?:\/\//i;
const MAILTO_PATTERN = /^mailto:/i;
const WHITESPACE_OR_CONTROL = /[\s\u0000-\u001f\u007f-\u009f]/;
const CONTROL_CHARACTER = /[\u0000-\u001f\u007f-\u009f]/;
const SIZE_PATTERN = /^\d+(?:\.\d+)?%?$/;

function isValidHref(value: unknown, filePath: string): value is string {
  if (typeof value !== 'string') return false;
  if (value.length === 0) return false;
  if (value !== value.trim()) return false;
  if (WHITESPACE_OR_CONTROL.test(value)) return false;
  if (value.startsWith('//') || value.startsWith('/\\')) return false;
  if (HTTP_PATTERN.test(value)) return true;
  if (MAILTO_PATTERN.test(value)) return true;
  if (value.startsWith('#')) return true;
  return resolveFromFile(filePath, value) !== null;
}

function isValidImageSrc(value: unknown, filePath: string): value is string {
  if (typeof value !== 'string') return false;
  if (value.length === 0) return false;
  if (value !== value.trim()) return false;
  if (CONTROL_CHARACTER.test(value)) return false;
  if (DATA_IMAGE_PATTERN.test(value)) return true;
  if (HTTP_PATTERN.test(value)) return true;
  return resolveFromFile(filePath, value) !== null;
}

function isCheckbox(value: unknown): boolean {
  return typeof value === 'string' && value.toLowerCase() === 'checkbox';
}

/**
 * Rehype plugin that runs after raw HTML parsing and before rehype-sanitize.
 * It only handles what the sanitize schema cannot express:
 * - drops non-checkbox inputs, normalizes checkbox inputs;
 * - validates `a[href]` and `img[src]`, removing invalid values;
 * - keeps only numeric/percentage `width`/`height` on images.
 */
export function rehypeMarkdownPolicy(options: MarkdownPolicyOptions = {}) {
  const filePath = options.filePath ?? '';
  return (tree: Root): void => {
    const walk = (parent: Root | Element): void => {
      const children: ElementContent[] = [];
      for (const node of parent.children) {
        if (node.type === 'doctype') continue;
        if (node.type !== 'element') {
          children.push(node);
          continue;
        }
        if (node.tagName === 'input') {
          if (!isCheckbox(node.properties.type)) continue;
          const checked = node.properties.checked;
          const properties: Element['properties'] = { type: 'checkbox', disabled: true };
          if (checked !== undefined && checked !== false) properties.checked = true;
          node.properties = properties;
          children.push(node);
          continue;
        }
        if (node.tagName === 'a') {
          if (node.properties.href !== undefined && !isValidHref(node.properties.href, filePath)) {
            delete node.properties.href;
          }
        } else if (node.tagName === 'img') {
          if (node.properties.src !== undefined && !isValidImageSrc(node.properties.src, filePath)) {
            delete node.properties.src;
          }
          for (const size of ['width', 'height'] as const) {
            const value = node.properties[size];
            if (value !== undefined && !SIZE_PATTERN.test(String(value))) delete node.properties[size];
          }
        }
        walk(node);
        children.push(node);
      }
      parent.children = children;
    };
    walk(tree);
  };
}
