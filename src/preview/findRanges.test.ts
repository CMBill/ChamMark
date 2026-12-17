import { describe, expect, test } from 'vitest';
import { findMatchRanges, locateMatch } from './findRanges';

describe('findMatchRanges', () => {
  test('matches case-insensitively and trims the query', () => {
    expect(findMatchRanges('Hello hello HELLO', 'hello')).toEqual([
      { start: 0, end: 5 },
      { start: 6, end: 11 },
      { start: 12, end: 17 },
    ]);
    expect(findMatchRanges('abc ABC', '  aBc  ')).toEqual([
      { start: 0, end: 3 },
      { start: 4, end: 7 },
    ]);
  });

  test('returns nothing for an empty or blank query', () => {
    expect(findMatchRanges('abc', '')).toEqual([]);
    expect(findMatchRanges('abc', '   ')).toEqual([]);
  });

  test('does not return overlapping matches', () => {
    expect(findMatchRanges('aaaa', 'aa')).toEqual([
      { start: 0, end: 2 },
      { start: 2, end: 4 },
    ]);
  });

  test('maps indices back when lowercase folding changes length', () => {
    // 'İ'.toLowerCase() is two UTF-16 units ('i' + combining dot).
    expect(findMatchRanges('İstanbul istanbul', 'istanbul')).toEqual([{ start: 9, end: 17 }]);
    expect(findMatchRanges('aİb', 'i')).toEqual([{ start: 1, end: 2 }]);
    expect(findMatchRanges('İ', 'i')).toEqual([{ start: 0, end: 1 }]);
  });

  test('handles Unicode text and Chinese queries', () => {
    expect(findMatchRanges('这里的中文标题和中文', '中文')).toEqual([
      { start: 3, end: 5 },
      { start: 8, end: 10 },
    ]);
    expect(findMatchRanges('末尾标记词 QUARTZ-END-42 结束', 'quartz-end-42')).toEqual([
      { start: 6, end: 19 },
    ]);
  });

  test('keeps special characters literal', () => {
    expect(findMatchRanges('a.b a+b a.b', 'a.b')).toEqual([
      { start: 0, end: 3 },
      { start: 8, end: 11 },
    ]);
  });
});

describe('locateMatch', () => {
  const pieces = [
    { start: 0, end: 5 },
    { start: 5, end: 11 },
    { start: 11, end: 15 },
  ];

  test('maps matches that stay inside one piece', () => {
    expect(locateMatch(pieces, { start: 1, end: 4 })).toEqual({
      startPiece: 0,
      startOffset: 1,
      endPiece: 0,
      endOffset: 4,
    });
    expect(locateMatch(pieces, { start: 6, end: 11 })).toEqual({
      startPiece: 1,
      startOffset: 1,
      endPiece: 1,
      endOffset: 6,
    });
  });

  test('maps matches spanning adjacent token spans', () => {
    expect(locateMatch(pieces, { start: 3, end: 8 })).toEqual({
      startPiece: 0,
      startOffset: 3,
      endPiece: 1,
      endOffset: 3,
    });
    expect(locateMatch(pieces, { start: 5, end: 15 })).toEqual({
      startPiece: 1,
      startOffset: 0,
      endPiece: 2,
      endOffset: 4,
    });
  });

  test('rejects ranges outside the available pieces', () => {
    expect(locateMatch(pieces, { start: 0, end: 16 })).toBeNull();
    expect(locateMatch([], { start: 0, end: 1 })).toBeNull();
    expect(locateMatch([{ start: 0, end: 2 }, { start: 4, end: 6 }], { start: 2, end: 4 })).toBeNull();
  });
});
