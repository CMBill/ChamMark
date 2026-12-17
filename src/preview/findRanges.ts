// Case-folded match ranges. Derived from OpenChamber
// (https://github.com/openchamber/openchamber), Copyright (c) 2025 Bohdan
// Triapitsyn — MIT License, see THIRD_PARTY_NOTICES.md.

export type MatchRange = { start: number; end: number };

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
