// Heading extraction, slugs, and anchor scrolling for the preview outline and
// in-page links. Adapted from OpenChamber's preview headings/find helpers
// (Copyright (c) 2025 Bohdan Triapitsyn — MIT License, see THIRD_PARTY_NOTICES.md).

export type PreviewHeading = {
  element: HTMLElement;
  level: number;
  text: string;
};

const HEADING_SELECTOR = 'h1, h2, h3, h4, h5, h6';

/** Heading text with KaTeX replaced by its TeX source, whitespace collapsed. */
export function extractHeadingText(element: Element): string {
  const clone = element.cloneNode(true) as Element;
  for (const katex of Array.from(clone.querySelectorAll('.katex'))) {
    const annotation = katex.querySelector('.katex-mathml annotation');
    if (annotation) {
      katex.replaceWith(clone.ownerDocument.createTextNode(annotation.textContent ?? ''));
    } else {
      katex.querySelector('.katex-mathml')?.remove();
    }
  }
  return (clone.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** Read headings inside the `[data-markdown-content]` root, in document order. */
export function readHeadings(container: Element): PreviewHeading[] {
  const headings: PreviewHeading[] = [];
  for (const element of container.querySelectorAll<HTMLElement>(HEADING_SELECTOR)) {
    const text = extractHeadingText(element);
    if (text) {
      headings.push({ element, level: Number(element.tagName.charAt(1)), text });
    }
  }
  return headings;
}

/** GitHub-style slug: lowercase, keep letters/numbers/whitespace/-/_, spaces to `-`. */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s+/gu, '-');
}

/**
 * Effective anchor ids for a list of headings: an author-provided `id` wins;
 * otherwise `slugify(text)`, with `-1`, `-2`, ... appended on collisions
 * (including collisions with author-provided ids anywhere in the document).
 */
export function effectiveAnchors(headings: Array<{ element: Element; text: string }>): string[] {
  const used = new Set<string>();
  for (const heading of headings) {
    const id = heading.element.getAttribute('id');
    if (id) used.add(id);
  }
  return headings.map((heading) => {
    const explicit = heading.element.getAttribute('id');
    if (explicit) return explicit;
    const base = slugify(heading.text);
    let candidate = base;
    let suffix = 1;
    while (used.has(candidate)) {
      candidate = `${base}-${suffix}`;
      suffix += 1;
    }
    used.add(candidate);
    return candidate;
  });
}

export function findHeadingForFragment(container: Element, fragment: string): HTMLElement | null {
  let decoded = fragment;
  try {
    decoded = decodeURIComponent(fragment);
  } catch {
    decoded = fragment;
  }
  if (!decoded) return null;
  const headings = readHeadings(container);
  if (headings.length === 0) return null;
  const anchors = effectiveAnchors(headings);
  const exact = anchors.indexOf(decoded);
  if (exact !== -1) return headings[exact].element;
  const wantedSlug = slugify(decoded);
  if (!wantedSlug) return null;
  const byText = headings.findIndex((heading) => slugify(heading.text) === wantedSlug);
  return byText === -1 ? null : headings[byText].element;
}

/** Scroll `element` to the top of `scroller`, leaving `offset` pixels of air. */
export function scrollElementToTop(element: Element, scroller: HTMLElement, offset = 16): void {
  const rect = element.getBoundingClientRect();
  const view = scroller.getBoundingClientRect();
  scroller.scrollTop = Math.max(0, scroller.scrollTop + rect.top - view.top - offset);
}

/** Scroll to a `#fragment` target; does nothing when no heading matches. */
export function scrollToFragment(fragment: string, container: Element, scroller: HTMLElement): boolean {
  const heading = findHeadingForFragment(container, fragment);
  if (!heading) return false;
  scrollElementToTop(heading, scroller, 16);
  return true;
}
