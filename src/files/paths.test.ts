import { describe, expect, test } from 'vitest';
import { basenameOf, dirnameOf, resolveFromFile, resolveRelativePath } from './paths';

describe('paths', () => {
  test('normalizes relative paths against the current file directory', () => {
    expect(resolveFromFile('short/article.md', 'other.md')).toBe('short/other.md');
    expect(resolveFromFile('short/article.md', './images/dot.png')).toBe('short/images/dot.png');
    expect(resolveFromFile('short/article.md', 'images/../other.md')).toBe('short/other.md');
    expect(resolveFromFile('short/article.md', '../root.md')).toBe('root.md');
    expect(resolveFromFile('short/article.md', 'a//b.md')).toBe('short/a/b.md');
    expect(resolveFromFile('article.md', 'other.md')).toBe('other.md');
    expect(resolveFromFile('short/article.md', 'images/my pic.png')).toBe('short/images/my pic.png');
  });

  test('strips query and fragment before normalizing', () => {
    expect(resolveFromFile('short/article.md', 'other.md?x=1')).toBe('short/other.md');
    expect(resolveFromFile('short/article.md', 'other.md#section')).toBe('short/other.md');
    expect(resolveFromFile('short/article.md', 'other.md?x=1#section?y')).toBe('short/other.md');
    expect(resolveFromFile('short/article.md', 'other.md#section?y')).toBe('short/other.md');
  });

  test('decodes percent encoding exactly once', () => {
    expect(resolveFromFile('short/article.md', '%6fther.md')).toBe('short/other.md');
    expect(resolveFromFile('short/article.md', '%E4%B8%AD%E6%96%87.md')).toBe('short/中文.md');
    expect(resolveFromFile('short/article.md', 'images%2Fdot.png')).toBe('short/images/dot.png');
    expect(resolveFromFile('short/article.md', 'a%23b.md')).toBe('short/a#b.md');
    expect(resolveFromFile('short/article.md', '%252e%252e/x.md')).toBe('short/%2e%2e/x.md');
    expect(resolveFromFile('short/article.md', '%E0%A4%A.md')).toBeNull();
    expect(resolveFromFile('short/article.md', '%')).toBeNull();
  });

  test('rejects escapes from the root and the root directory itself', () => {
    expect(resolveFromFile('short/article.md', '../../outside.md')).toBeNull();
    expect(resolveFromFile('short/article.md', 'a/../../ok.md')).toBe('ok.md');
    expect(resolveFromFile('short/article.md', 'a/../../../outside.md')).toBeNull();
    expect(resolveFromFile('article.md', '../outside.md')).toBeNull();
    expect(resolveFromFile('short/article.md', '..')).toBeNull();
    expect(resolveFromFile('short/article.md', '../..')).toBeNull();
    expect(resolveFromFile('short/article.md', '.')).toBeNull();
    expect(resolveFromFile('short/article.md', './')).toBeNull();
    expect(resolveFromFile('short/article.md', 'a/..')).toBeNull();
    expect(resolveFromFile('short/article.md', '%2e%2e/%2e%2e/x.md')).toBeNull();
    expect(resolveFromFile('short/article.md', '%2e%2e')).toBeNull();
  });

  test('rejects empty paths, queries, fragments, NUL, backslashes, leading slashes and protocols', () => {
    expect(resolveFromFile('short/article.md', '')).toBeNull();
    expect(resolveFromFile('short/article.md', '?x=1')).toBeNull();
    expect(resolveFromFile('short/article.md', '#anchor')).toBeNull();
    expect(resolveFromFile('short/article.md', 'other.md%00.png')).toBeNull();
    expect(resolveFromFile('short/article.md', 'images\\dot.png')).toBeNull();
    expect(resolveFromFile('short/article.md', '%5C..%5Cx.md')).toBeNull();
    expect(resolveFromFile('short/article.md', '/etc/passwd')).toBeNull();
    expect(resolveFromFile('short/article.md', '%2Fetc%2Fpasswd')).toBeNull();
    expect(resolveFromFile('short/article.md', 'http://example.com/a.md')).toBeNull();
    expect(resolveFromFile('short/article.md', 'https://example.com/a.md')).toBeNull();
    expect(resolveFromFile('short/article.md', 'mailto:a@example.com')).toBeNull();
    expect(resolveFromFile('short/article.md', 'javascript:alert(1')).toBeNull();
    expect(resolveFromFile('short/article.md', '%6Aavascript:alert(1)')).toBeNull();
    expect(resolveFromFile('short/article.md', 'data:text/html,<b>x')).toBeNull();
    expect(resolveFromFile('short/article.md', 'C:/Windows/win.ini')).toBeNull();
  });

  test('rejects protocol-relative references from the raw value', () => {
    expect(resolveRelativePath('', '//example.com/x.png')).toBeNull();
    expect(resolveRelativePath('short', '//example.com/x.png')).toBeNull();
    expect(resolveRelativePath('short', '/\\example.com/x.png')).toBeNull();
    expect(resolveFromFile('short/article.md', '//example.com/x.md')).toBeNull();
    expect(resolveFromFile('short/article.md', '/\\example.com/x.md')).toBeNull();
  });

  test('dirname and basename helpers', () => {
    expect(dirnameOf('short/article.md')).toBe('short');
    expect(dirnameOf('article.md')).toBe('');
    expect(basenameOf('short/article.md')).toBe('article.md');
    expect(basenameOf('article.md')).toBe('article.md');
  });
});
