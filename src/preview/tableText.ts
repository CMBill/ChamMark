const KATEX_TEX_SELECTOR = 'annotation[encoding="application/x-tex"]';

function isKaTeX(element: Element): boolean {
  return element.classList.contains('katex') || element.classList.contains('katex-display');
}

function formulaText(element: Element): string | null {
  const annotation = element.querySelector(KATEX_TEX_SELECTOR);
  const tex = annotation?.textContent?.trim();
  return tex ? `$${tex}$` : null;
}

function rawCellText(cell: Element): string {
  const parts: string[] = [];

  const walk = (node: Node): void => {
    if (node.nodeType === 3) {
      parts.push(node.nodeValue ?? '');
      return;
    }
    if (node.nodeType !== 1) return;
    const element = node as Element;
    const tag = element.tagName.toLowerCase();
    if (tag === 'script' || tag === 'style' || tag === 'template') return;
    if (isKaTeX(element)) {
      const formula = formulaText(element);
      if (formula) {
        parts.push(formula);
        return;
      }
      const rendered = element.querySelector('.katex-html');
      if (rendered) {
        walk(rendered);
        return;
      }
    }
    if (element.classList.contains('katex-mathml')) return;
    if (tag === 'br') {
      parts.push(' ');
      return;
    }
    if (tag === 'img') {
      parts.push(element.getAttribute('alt') ?? '');
      return;
    }
    if (tag === 'input' && (element.getAttribute('type') ?? '').toLowerCase() === 'checkbox') {
      const checked =
        typeof (element as HTMLInputElement).checked === 'boolean'
          ? (element as HTMLInputElement).checked
          : element.hasAttribute('checked');
      parts.push(checked ? '[x]' : '[ ]');
      return;
    }
    for (const child of Array.from(element.childNodes)) walk(child);
  };

  walk(cell);
  return parts.join('').replace(/\s+/g, ' ').trim();
}

function escapeTableCell(value: string): string {
  return value.replace(/\|/g, '\\|');
}

function alignmentMarker(cell: Element): string {
  const align = (cell.getAttribute('align') ?? '').toLowerCase();
  if (align === 'center') return ':---:';
  if (align === 'right') return '---:';
  if (align === 'left') return ':---';
  return '---';
}

function padCells(cells: string[], count: number): string[] {
  if (cells.length >= count) return cells;
  return [...cells, ...Array<string>(count - cells.length).fill('')];
}

/** Serialize a rendered HTML table as a Markdown pipe table. */
export function tableToMarkdown(table: HTMLTableElement): string {
  const allRows = Array.from(table.rows);
  if (allRows.length === 0) return '';

  const headerRow = allRows.find((row) => row.closest('thead')) ?? allRows[0];
  const headerCells = Array.from(headerRow.cells);
  const bodyRows = allRows.filter((row) => row !== headerRow);
  const rows = bodyRows.map((row) => Array.from(row.cells).map((cell) => rawCellText(cell)));
  const columnCount = Math.max(headerCells.length, ...rows.map((cells) => cells.length));
  if (columnCount === 0) return '';

  const formatRow = (cells: string[]): string =>
    `| ${padCells(cells, columnCount).map(escapeTableCell).join(' | ')} |`;

  const header = formatRow(headerCells.map((cell) => rawCellText(cell)));
  const alignment = `| ${padCells(headerCells.map((cell) => alignmentMarker(cell)), columnCount).join(' | ')} |`;
  return [header, alignment, ...rows.map(formatRow)].join('\n');
}
