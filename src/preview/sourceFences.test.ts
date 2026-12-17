import { describe, expect, test } from 'vitest';
import type { HighlightLine } from './highlightClient';
import { overlayFenceLines, scanSourceFences } from './sourceFences';

const line = (text: string): HighlightLine => (text ? [{ content: text, offset: 0 }] : []);

describe('scanSourceFences', () => {
  test('finds backtick and tilde fences with language info', () => {
    const content = [
      '# 标题',
      '',
      '```ts title="demo"',
      'const x = 1;',
      '',
      'console.log(x);',
      '```',
      '',
      '~~~{.py}',
      'print("hi")',
      '~~~~',
      '',
      '    ```js',
      '    not a fence',
    ].join('\n');

    const fences = scanSourceFences(content);
    expect(fences).toHaveLength(2);
    expect(fences[0]).toMatchObject({
      startLine: 2,
      contentStartLine: 3,
      contentEndLine: 6,
      endLine: 6,
      language: 'ts',
      code: 'const x = 1;\n\nconsole.log(x);',
    });
    expect(fences[1]).toMatchObject({
      startLine: 8,
      contentStartLine: 9,
      contentEndLine: 10,
      endLine: 10,
      language: 'py',
      code: 'print("hi")',
    });
  });

  test('handles empty and unclosed fences', () => {
    const content = ['```', '```', '', '~~~unknown', 'raw', 'no close'].join('\n');
    const fences = scanSourceFences(content);
    expect(fences).toHaveLength(2);
    expect(fences[0]).toMatchObject({
      contentStartLine: 1,
      contentEndLine: 1,
      endLine: 1,
      language: '',
      code: '',
    });
    expect(fences[1]).toMatchObject({
      startLine: 3,
      contentStartLine: 4,
      contentEndLine: 6,
      endLine: 6,
      language: 'unknown',
      code: 'raw\nno close',
    });
  });

  test('requires a longer closing fence and ignores invalid openers', () => {
    const longer = scanSourceFences(['````ts', 'line1', '```', '````'].join('\n'));
    expect(longer).toHaveLength(1);
    expect(longer[0]).toMatchObject({
      contentEndLine: 3,
      endLine: 3,
      code: 'line1\n```',
    });

    const invalid = [
      '```not-a-fence`',
      '``` inline ```',
      '    ```js',
      '    const x = 1;',
      '    ```',
    ].join('\n');
    expect(scanSourceFences(invalid)).toEqual([]);
    expect(scanSourceFences('')).toEqual([]);
  });

  test('handles CRLF line endings without leaking carriage returns', () => {
    const fences = scanSourceFences('```ts\r\nconst x = 1;\r\n```\r\n');
    expect(fences).toHaveLength(1);
    expect(fences[0]).toMatchObject({
      startLine: 0,
      contentStartLine: 1,
      contentEndLine: 2,
      endLine: 2,
      language: 'ts',
      code: 'const x = 1;',
    });
  });
});

describe('overlayFenceLines', () => {
  const content = ['# 标题', '```ts', 'const x = 1;', '', 'console.log(x);', '```', '结尾'].join('\n');
  const fences = scanSourceFences(content);
  const base = content.split('\n').map(line);
  const fenceLines = [line('const'), line(' x'), line(' = 1;')];

  test('uses fence tokens only inside the fence content lines', () => {
    const merged = overlayFenceLines(base, fences, new Map([[fences[0].id, fenceLines]]));
    expect(merged[0]).toEqual(base[0]);
    expect(merged[1]).toEqual(base[1]);
    expect(merged[2]).toEqual(line('const'));
    expect(merged[3]).toEqual(line(' x'));
    expect(merged[4]).toEqual(line(' = 1;'));
    expect(merged[5]).toEqual(base[5]);
    expect(merged[6]).toEqual(base[6]);
    // The base token lines are not mutated.
    expect(base[2]).toEqual(line('const x = 1;'));
  });

  test('keeps base tokens when a fence result is missing or has the wrong line count', () => {
    expect(overlayFenceLines(base, fences, new Map())).toEqual(base);
    const wrong = overlayFenceLines(base, fences, new Map([[fences[0].id, fenceLines.slice(0, 2)]]));
    expect(wrong).toEqual(base);
  });
});
