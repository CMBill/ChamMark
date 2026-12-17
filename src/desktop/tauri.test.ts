import { beforeEach, describe, expect, test, vi } from 'vitest';

const { invokeMock } = vi.hoisted(() => ({ invokeMock: vi.fn() }));

vi.mock('@tauri-apps/api/core', () => ({
  invoke: invokeMock,
  isTauri: () => true,
}));
vi.mock('@tauri-apps/api/event', () => ({
  listen: vi.fn(async () => () => {}),
}));
vi.mock('@tauri-apps/api/webview', () => ({
  getCurrentWebview: () => ({ onDragDropEvent: vi.fn(async () => () => {}) }),
}));

import {
  directoryHandleFromOpenFile,
  drainPendingOpenFiles,
  openDroppedFile,
  openExternalUrl,
  pickTauriDirectory,
} from './tauri';
import { listMarkdownFiles, readFileByPath } from '../files/directory';

describe('Tauri bridge', () => {
  beforeEach(() => {
    invokeMock.mockReset();
  });

  test('pickTauriDirectory returns null on cancel and a handle when picked', async () => {
    invokeMock.mockResolvedValueOnce(null);
    await expect(pickTauriDirectory()).resolves.toBeNull();
    expect(invokeMock).toHaveBeenCalledWith('pick_directory');

    invokeMock.mockResolvedValueOnce({ rootId: 'root-1', name: 'fixtures' });
    const handle = await pickTauriDirectory();
    expect(handle?.kind).toBe('directory');
    expect(handle?.name).toBe('fixtures');
  });

  test('directory handles list folders and read files through root-scoped commands', async () => {
    invokeMock.mockImplementation(async (command: string, args: Record<string, string>) => {
      if (command === 'read_directory') {
        if (args.path === '') {
          return [
            { name: 'short', kind: 'directory' },
            { name: 'frontmatter.md', kind: 'file' },
          ];
        }
        if (args.path === 'short') {
          return [
            { name: 'article.md', kind: 'file' },
            { name: 'images', kind: 'directory' },
          ];
        }
        if (args.path === 'short/images') return [{ name: 'dot.png', kind: 'file' }];
        throw new Error('missing');
      }
      if (command === 'read_file') {
        expect(args.rootId).toBe('root-1');
        if (args.path === 'short/article.md') return new TextEncoder().encode('# Article').buffer;
        if (args.path === 'short/images/dot.png') return [1, 2, 3];
        throw new Error('missing');
      }
      throw new Error(`unexpected command ${command}`);
    });

    const handle = directoryHandleFromOpenFile({ rootId: 'root-1', rootName: 'fixtures', filePath: 'frontmatter.md' });
    expect(handle.name).toBe('fixtures');
    expect(await listMarkdownFiles(handle)).toEqual(['frontmatter.md', 'short/article.md']);

    const article = await readFileByPath(handle, 'short/article.md');
    expect(article.name).toBe('article.md');
    expect(await article.text()).toBe('# Article');
    expect(invokeMock).toHaveBeenCalledWith('read_file', { rootId: 'root-1', path: 'short/article.md' });

    const image = await readFileByPath(handle, 'short/images/dot.png');
    expect([...new Uint8Array(await image.arrayBuffer())]).toEqual([1, 2, 3]);
  });

  test('open-file queue, dropped files and external links invoke the expected commands', async () => {
    invokeMock.mockResolvedValueOnce([{ rootId: 'r', rootName: 'fixtures', filePath: 'unsafe.md' }]);
    await expect(drainPendingOpenFiles()).resolves.toEqual([
      { rootId: 'r', rootName: 'fixtures', filePath: 'unsafe.md' },
    ]);
    expect(invokeMock).toHaveBeenLastCalledWith('drain_pending_files');

    invokeMock.mockResolvedValueOnce({ rootId: 'r', rootName: 'fixtures', filePath: 'a.md' });
    await openDroppedFile('D:/x/a.md');
    expect(invokeMock).toHaveBeenLastCalledWith('open_dropped_file', { path: 'D:/x/a.md' });

    invokeMock.mockResolvedValueOnce(undefined);
    await openExternalUrl('https://example.com/');
    expect(invokeMock).toHaveBeenLastCalledWith('open_external', { url: 'https://example.com/' });

    invokeMock.mockRejectedValueOnce('不支持的链接类型');
    await expect(openExternalUrl('file:///etc/passwd')).rejects.toBe('不支持的链接类型');
  });
});
