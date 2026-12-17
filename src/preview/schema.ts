import type rehypeSanitize from 'rehype-sanitize';

export type SanitizeSchema = NonNullable<Parameters<typeof rehypeSanitize>[0]>;

/**
 * Sanitize schema for previewed Markdown. Policy (rehypeMarkdownPolicy) runs
 * before this and handles URL and input validation; everything else is decided
 * here. Attributes not listed are removed, including style, class (unless
 * listed), id (except on headings), event handlers, target, rel, srcset, etc.
 */
export const markdownSchema: SanitizeSchema = {
  tagNames: [
    'a', 'abbr', 'b', 'blockquote', 'br', 'code', 'dd', 'del', 'details', 'div', 'dl', 'dt',
    'em', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'i', 'img', 'input', 'ins', 'kbd', 'li',
    'mark', 'ol', 'p', 'pre', 'q', 's', 'samp', 'section', 'span', 'strike', 'strong', 'sub',
    'summary', 'sup', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'tt', 'ul', 'var',
  ],
  strip: [
    'script', 'style', 'iframe', 'frame', 'frameset', 'object', 'embed', 'svg', 'math', 'form',
    'template', 'noscript', 'textarea', 'select', 'option', 'button', 'canvas', 'audio', 'video',
    'source', 'track', 'picture', 'link', 'meta', 'base',
  ],
  attributes: {
    '*': ['title', 'align'],
    a: ['href'],
    blockquote: [['dataAlert', 'note', 'tip', 'important', 'warning', 'caution']],
    code: [['className', /^language-[\w#+.-]+$/]],
    img: ['src', 'alt', 'title', 'width', 'height'],
    input: ['type', 'checked', 'disabled'],
    li: [['className', 'task-list-item']],
    ul: [['className', 'contains-task-list']],
    ol: [['className', 'contains-task-list'], 'start'],
    details: ['open'],
    td: ['colSpan', 'rowSpan'],
    th: ['colSpan', 'rowSpan'],
    h1: ['id'],
    h2: ['id'],
    h3: ['id'],
    h4: ['id'],
    h5: ['id'],
    h6: ['id'],
  },
  protocols: {
    href: ['http', 'https', 'mailto'],
    src: ['http', 'https', 'data'],
  },
  required: { input: { type: 'checkbox', disabled: true } },
  clobberPrefix: '',
};
