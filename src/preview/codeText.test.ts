import React from 'react';
import { describe, expect, test } from 'vitest';
import { flattenText, readCodeBlock, readCodeLanguage, stripFinalLineBreak } from './codeText';

describe('codeText', () => {
  test('flattens nested react text without changing whitespace', () => {
    const node = React.createElement(
      'code',
      { className: 'language-js' },
      'const ',
      React.createElement('span', null, 'x'),
      " = '  hi';\n",
    );
    expect(flattenText(node)).toBe("const x = '  hi';\n");
  });

  test('reads fence language and strips exactly one final line break', () => {
    const code = React.createElement('code', { className: 'language-ts' }, 'line 1\nline 2\n');
    expect(readCodeBlock(code)).toEqual({ language: 'ts', code: 'line 1\nline 2' });

    const blankLine = React.createElement('code', { className: 'language-c++' }, 'line 1\n\n');
    expect(readCodeBlock(blankLine)).toEqual({ language: 'c++', code: 'line 1\n' });
  });

  test('falls back to text and ignores unrelated classes', () => {
    const plain = React.createElement('code', null, 'plain\n');
    expect(readCodeBlock(plain)).toEqual({ language: 'text', code: 'plain' });
    expect(readCodeLanguage(React.createElement('code', { className: 'evil language-js' }, 'x'))).toBe('js');
    expect(readCodeLanguage(React.createElement('code', { className: 'evil' }, 'x'))).toBe('text');
  });

  test('handles CRLF and strings without a final line break', () => {
    expect(stripFinalLineBreak('a\r\n')).toBe('a');
    expect(stripFinalLineBreak('a\n\n')).toBe('a\n');
    expect(stripFinalLineBreak('a')).toBe('a');
    expect(stripFinalLineBreak('')).toBe('');
  });
});
