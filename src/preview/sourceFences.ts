import type { HighlightLine } from './highlightClient';

export type SourceFence = {
  id: string;
  /** Line containing the opening fence. */
  startLine: number;
  /** First line of code content (may equal contentEndLine when empty). */
  contentStartLine: number;
  /** One past the last code line (or the closing fence line). */
  contentEndLine: number;
  /** Line containing the closing fence, or the line count when unclosed. */
  endLine: number;
  language: string;
  code: string;
};

const OPEN_FENCE = /^( {0,3})(`{3,}|~{3,})(.*)$/;
const CLOSE_FENCE = /^( {0,3})(`+|~+)[ \t]*$/;

function withoutCarriageReturn(line: string): string {
  return line.endsWith('\r') ? line.slice(0, -1) : line;
}

function extractFenceLanguage(info: string): string {
  const first = info.trim().split(/\s+/, 1)[0] ?? '';
  if (!first) return '';
  const attribute = /^\{\.?([^}]+)\}$/.exec(first);
  return attribute ? attribute[1] : first;
}

function fenceFrom(
  lines: readonly string[],
  open: { startLine: number; language: string },
  endLine: number,
  contentEndLine: number,
): SourceFence {
  const contentLines = lines
    .slice(open.startLine + 1, contentEndLine)
    .map(withoutCarriageReturn);
  return {
    id: `fence-${open.startLine}`,
    startLine: open.startLine,
    contentStartLine: open.startLine + 1,
    contentEndLine,
    endLine,
    language: open.language,
    code: contentLines.join('\n'),
  };
}

/**
 * Find top-level fenced code blocks in Markdown source. Fences may be indented
 * by up to three spaces; an unclosed fence extends to the end of the file.
 */
export function scanSourceFences(content: string): SourceFence[] {
  if (!content) return [];
  const lines = content.split('\n');
  const fences: SourceFence[] = [];
  let open: { startLine: number; char: string; length: number; language: string } | null = null;

  for (let index = 0; index < lines.length; index += 1) {
    const line = withoutCarriageReturn(lines[index]);

    if (open) {
      const close = CLOSE_FENCE.exec(line);
      if (close && close[2][0] === open.char && close[2].length >= open.length) {
        fences.push(fenceFrom(lines, open, index, index));
        open = null;
      }
      continue;
    }

    const match = OPEN_FENCE.exec(line);
    if (!match) continue;
    const [, , sequence, info] = match;
    const char = sequence[0];
    if (char === '`' && info.includes('`')) continue;
    open = {
      startLine: index,
      char,
      length: sequence.length,
      language: extractFenceLanguage(info),
    };
  }

  if (open) {
    fences.push(fenceFrom(lines, open, lines.length, lines.length));
  }
  return fences;
}

/**
 * Replace base Markdown token lines inside each fence with its language
 * highlight result. Missing or mismatched results keep the base tokens.
 */
export function overlayFenceLines(
  baseLines: readonly HighlightLine[],
  fences: readonly SourceFence[],
  results: ReadonlyMap<string, readonly HighlightLine[]>,
): HighlightLine[] {
  const lines = baseLines.slice();
  for (const fence of fences) {
    const result = results.get(fence.id);
    if (!result) continue;
    const expected = fence.contentEndLine - fence.contentStartLine;
    if (expected <= 0 || result.length !== expected) continue;
    if (fence.contentStartLine < 0 || fence.contentEndLine > lines.length) continue;
    for (let offset = 0; offset < expected; offset += 1) {
      lines[fence.contentStartLine + offset] = result[offset];
    }
  }
  return lines;
}
