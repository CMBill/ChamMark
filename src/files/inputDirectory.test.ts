import { describe, expect, test } from 'vitest';
import { listMarkdownFiles, readFileByPath } from './directory';
import { createDirectoryHandleFromFiles } from './inputDirectory';

function relativeFile(path: string, content: string | Uint8Array): File {
  const name = path.split('/').pop() ?? path;
  const file = new File([content as BlobPart], name);
  Object.defineProperty(file, 'webkitRelativePath', { value: path });
  return file;
}

describe('createDirectoryHandleFromFiles', () => {
  test('strips the chosen root folder and serves files and nested folders', async () => {
    const dotBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const handle = createDirectoryHandleFromFiles([
      relativeFile('fixtures/frontmatter.md', '---\ntitle: x\n---\n'),
      relativeFile('fixtures/readme.markdown', '# Readme\n'),
      relativeFile('fixtures/short/article.md', '# Article\n\n![dot](images/dot.png)\n'),
      relativeFile('fixtures/short/images/dot.png', dotBytes),
      relativeFile('fixtures/.secret.md', '# hidden file'),
      relativeFile('fixtures/.hidden/secret.md', '# hidden folder'),
      relativeFile('fixtures/sketch.excalidraw.md', '# excalidraw'),
      relativeFile('fixtures/notes.txt', 'not markdown'),
    ]);
    expect(handle.name).toBe('fixtures');
    expect(await listMarkdownFiles(handle)).toEqual([
      'frontmatter.md',
      'readme.markdown',
      'short/article.md',
    ]);
    expect(await (await readFileByPath(handle, 'frontmatter.md')).text()).toBe('---\ntitle: x\n---\n');
    const article = await readFileByPath(handle, 'short/article.md');
    expect(article.name).toBe('article.md');
    expect(await article.text()).toContain('# Article');
    const dot = await readFileByPath(handle, 'short/images/dot.png');
    expect(new Uint8Array(await dot.arrayBuffer())).toEqual(dotBytes);
    await expect(readFileByPath(handle, 'short/missing.md')).rejects.toThrow();
    await expect(readFileByPath(handle, 'missing/article.md')).rejects.toThrow();
    const shortDir = await handle.getDirectoryHandle('short');
    expect(shortDir.name).toBe('short');
    await expect(handle.getFileHandle('short')).rejects.toThrow();
    await expect(handle.getDirectoryHandle('frontmatter.md')).rejects.toThrow();
    const permissions = handle as unknown as {
      queryPermission(): Promise<string>;
      requestPermission(): Promise<string>;
    };
    expect(await permissions.queryPermission()).toBe('granted');
    expect(await permissions.requestPermission()).toBe('granted');
  });

  test('handles files without a common root folder and empty selections', async () => {
    const flat = createDirectoryHandleFromFiles([
      relativeFile('a.md', '# A'),
      relativeFile('sub/b.md', '# B'),
    ], '选择的文件夹');
    expect(flat.name).toBe('选择的文件夹');
    expect(await listMarkdownFiles(flat)).toEqual(['a.md', 'sub/b.md']);
    expect(await (await readFileByPath(flat, 'sub/b.md')).text()).toBe('# B');

    const noRelativePath = new File(['# Plain'], 'plain.md');
    const plain = createDirectoryHandleFromFiles([noRelativePath]);
    expect(plain.name).toBe('选择的文件夹');
    expect(await listMarkdownFiles(plain)).toEqual(['plain.md']);

    const empty = createDirectoryHandleFromFiles([]);
    expect(empty.name).toBe('选择的文件夹');
    expect(await listMarkdownFiles(empty)).toEqual([]);
  });
});
