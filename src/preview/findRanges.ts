// Case-folded match ranges. Derived from OpenChamber
// (https://github.com/openchamber/openchamber), Copyright (c) 2025 Bohdan
// Triapitsyn — MIT License, see THIRD_PARTY_NOTICES.md.

export type MatchRange = { start: number; end: number };
export type TextPiece = { start: number; end: number };
export type PieceMatch = {
  startPiece: number;
  startOffset: number;
  endPiece: number;
  endOffset: number;
};

/**
 * Map a match in concatenated text back to offsets within adjacent pieces
 * (for example, the token spans that make up one highlighted code line).
 */
export const locateMatch = (pieces: readonly TextPiece[], match: MatchRange): PieceMatch | null => {
  let startPiece = -1;
  let endPiece = -1;
  for (let index = 0; index < pieces.length; index += 1) {
    const piece = pieces[index];
    if (match.start >= piece.start && match.start < piece.end) {
      startPiece = index;
      break;
    }
  }
  for (let index = 0; index < pieces.length; index += 1) {
    const piece = pieces[index];
    if (match.end > piece.start && match.end <= piece.end) {
      endPiece = index;
      break;
    }
  }
  if (startPiece < 0 || endPiece < startPiece) return null;
  return {
    startPiece,
    startOffset: match.start - pieces[startPiece].start,
    endPiece,
    endOffset: match.end - pieces[endPiece].start,
  };
};

/**
 * Find non-overlapping matches of `query` in `text`, ignoring case and trimming
 * the query. When lowercase folding changes string length (e.g. Turkish `İ`),
 * match indices in the folded string are mapped back to the original text.
 */
export const findMatchRanges = (text: string, query: string): MatchRange[] => {
  const normalized = query.trim().toLowerCase();
  const ranges: MatchRange[] = [];
  if (!normalized) {
    return ranges;
  }
  const lower = text.toLowerCase();
  const starts: number[] = [];
  const ends: number[] = [];
  if (lower.length !== text.length) {
    let offset = 0;
    for (const character of text) {
      const end = offset + character.length;
      for (let unit = 0; unit < character.toLowerCase().length; unit += 1) {
        starts.push(offset);
        ends.push(end);
      }
      offset = end;
    }
  }
  let cursor = 0;
  let previousEnd = 0;
  while (true) {
    const index = lower.indexOf(normalized, cursor);
    if (index === -1) {
      break;
    }
    const start = starts.length > 0 ? starts[index] : index;
    const end = ends.length > 0 ? ends[index + normalized.length - 1] : index + normalized.length;
    if (start >= previousEnd) {
      ranges.push({ start, end });
      previousEnd = end;
    }
    cursor = index + normalized.length;
  }
  return ranges;
};
