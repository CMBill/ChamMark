import { describe, expect, test } from 'vitest';
import { effectiveAnchors, slugify } from './headings';

const heading = (text: string, id?: string) => ({
  text,
  element: { getAttribute: (name: string) => (name === 'id' ? (id ?? null) : null) } as unknown as Element,
});

describe('slugify', () => {
  test('lowercases, keeps Unicode letters and numbers, and turns whitespace runs into dashes', () => {
    expect(slugify('Hello, World!')).toBe('hello-world');
    expect(slugify('中文标题')).toBe('中文标题');
    expect(slugify('Hello 中文 123')).toBe('hello-中文-123');
    expect(slugify('a  \t b')).toBe('a-b');
    expect(slugify('snake_case-and-dash')).toBe('snake_case-and-dash');
    expect(slugify('C++ & C#')).toBe('c-c');
    expect(slugify('  leading and trailing  ')).toBe('-leading-and-trailing-');
    expect(slugify('!!!')).toBe('');
  });
});

describe('effectiveAnchors', () => {
  test('uses author ids and generated slugs', () => {
    expect(effectiveAnchors([heading('One'), heading('Two', 'custom'), heading('三')])).toEqual([
      'one',
      'custom',
      '三',
    ]);
  });

  test('adds -1, -2 on duplicate slugs', () => {
    expect(effectiveAnchors([heading('Intro'), heading('Intro'), heading('Intro')])).toEqual([
      'intro',
      'intro-1',
      'intro-2',
    ]);
  });

  test('generated slugs keep incrementing past author ids', () => {
    expect(effectiveAnchors([heading('Intro'), heading('Intro', 'intro'), heading('Intro')])).toEqual([
      'intro-1',
      'intro',
      'intro-2',
    ]);
    expect(effectiveAnchors([heading('Intro'), heading('Intro', 'intro-1'), heading('Intro'), heading('Intro')])).toEqual([
      'intro',
      'intro-1',
      'intro-2',
      'intro-3',
    ]);
    expect(effectiveAnchors([heading('Custom', 'custom'), heading('Custom'), heading('Custom')])).toEqual([
      'custom',
      'custom-1',
      'custom-2',
    ]);
  });
});
