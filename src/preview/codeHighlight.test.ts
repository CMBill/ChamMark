import type { HighlightResult } from '@streamdown/code';
import { describe, expect, test } from 'vitest';
import { codeHighlighter } from './codeHighlight';

function highlight(code: string, language: string): Promise<HighlightResult> {
  return new Promise((resolve) => {
    const immediate = codeHighlighter.highlight(
      {
        code,
        language: language as Parameters<typeof codeHighlighter.highlight>[0]['language'],
        themes: codeHighlighter.getThemes(),
        isIncomplete: false,
      },
      resolve,
    );
    if (immediate) resolve(immediate);
  });
}

describe('codeHighlighter', () => {
  test('recognizes aliases and rejects unknown languages', () => {
    expect(codeHighlighter.supportsLanguage('ts')).toBe(true);
    expect(codeHighlighter.supportsLanguage('typescript')).toBe(true);
    const unknown = 'does-not-exist' as Parameters<typeof codeHighlighter.supportsLanguage>[0];
    expect(codeHighlighter.supportsLanguage(unknown)).toBe(false);
  });

  test('highlights asynchronously, preserves lines and caches results', async () => {
    const code = "const greeting: string = 'hello';\n\nconsole.log(greeting); // note";
    const result = await highlight(code, 'ts');
    const lines = result.tokens.map((line) => line.map((token) => token.content).join(''));
    expect(lines.join('\n')).toBe(code);
    expect(result.tokens).toHaveLength(3);
    expect(result.tokens[1]).toEqual([]);
    const tokens = result.tokens.flat();
    expect(tokens.length).toBeGreaterThan(1);
    expect(tokens.some((token) => Boolean(token.htmlStyle?.color))).toBe(true);
    expect(tokens.some((token) => Boolean(token.htmlStyle?.['--shiki-dark']))).toBe(true);

    const cached = codeHighlighter.highlight({
      code,
      language: 'ts',
      themes: codeHighlighter.getThemes(),
      isIncomplete: false,
    });
    expect(cached).toBe(result);
  });
});
