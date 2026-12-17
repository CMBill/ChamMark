import { describe, expect, test } from 'vitest';
import { blockKey, estimateHeight } from './window';

describe('blockKey', () => {
  test('matches the djb2 `${index}:${length}:${hash}` format', () => {
    expect(blockKey(0, '')).toBe('0:0:5381');
    expect(blockKey(3, 'abc')).toBe('3:3:193485963');
    expect(blockKey(12, '# Hello\n\nworld')).toBe('12:14:3747033048');
  });

  test('depends on index and content', () => {
    expect(blockKey(1, 'same')).not.toBe(blockKey(2, 'same'));
    expect(blockKey(1, 'same')).not.toBe(blockKey(1, 'same!'));
    expect(blockKey(1, 'same')).toBe(blockKey(1, 'same'));
  });
});

describe('estimateHeight', () => {
  test('counts at least one line per source line', () => {
    expect(estimateHeight('', 80)).toBe(24);
    expect(estimateHeight('abc', 80)).toBe(24);
    expect(estimateHeight('a\n\nb', 20)).toBe(72);
    expect(estimateHeight('a'.repeat(81), 80)).toBe(48);
    expect(estimateHeight('a\nb\nc', 20)).toBe(72);
  });

  test('wraps long lines at charsPerLine', () => {
    expect(estimateHeight('a'.repeat(40), 20)).toBe(48);
    expect(estimateHeight('a'.repeat(41), 20)).toBe(72);
    expect(estimateHeight(`${'a'.repeat(21)}\n${'b'.repeat(40)}`, 20)).toBe(96);
  });
});
