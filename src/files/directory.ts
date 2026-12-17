// Directory opening, recursive Markdown listing, and file reads.
import { isTauriRuntime, pickTauriDirectory } from '../desktop/tauri';
import { pickDirectoryInput } from './inputDirectory';

export const MARKDOWN_EXTENSION_PATTERN = /\.(?:md|markdown)$/i;

const isMarkdownFileName = (name: string): boolean => {
  const lower = name.toLowerCase();
  if (lower.endsWith('.excalidraw.md')) return false;
  return lower.endsWith('.md') || lower.endsWith('.markdown');
};

/**
 * Whether to use Chrome's native `showDirectoryPicker`. Electron webviews and
 * other embedded browsers expose the function but refuse the directory
 * permission with an AbortError after the folder is picked, so only Google
 * Chrome (identified by its UA-CH brand) uses the native picker; everything
 * else falls back to a `webkitdirectory` input.
 */
function hasNativeChromeDirectoryPicker(): boolean {
  if (typeof window.showDirectoryPicker !== 'function') return false;
  const uaData = (navigator as Navigator & {
    userAgentData?: { brands?: Array<{ brand: string }> };
  }).userAgentData;
  if (uaData?.brands && uaData.brands.length > 0) {
    return uaData.brands.some((entry) => entry.brand === 'Google Chrome');
  }
  const ua = navigator.userAgent || '';
  return /Chrome\/\d+/i.test(ua) && !/Electron\/|Edg\/|OPR\/|Firefox\//i.test(ua);
}

/**
 * Ask the user for a directory. In development with `?fixture` the directory
 * picker is replaced by the in-memory fixture handle. Returns null when the
 * user cancels the fallback folder chooser.
 */
export async function pickDirectory(): Promise<FileSystemDirectoryHandle | null> {
  if (import.meta.env.DEV && new URLSearchParams(window.location.search).has('fixture')) {
    const { createFixtureDirectory } = await import('../dev/fixtureDirectory');
    return createFixtureDirectory();
  }
  if (isTauriRuntime()) {
    return pickTauriDirectory();
  }
  if (hasNativeChromeDirectoryPicker()) {
    return window.showDirectoryPicker({ mode: 'read' });
  }
  return pickDirectoryInput();
}

/** Recursively list Markdown files below `root`, as sorted root-relative paths. */
export async function listMarkdownFiles(root: FileSystemDirectoryHandle): Promise<string[]> {
  const files: string[] = [];
  const walk = async (directory: FileSystemDirectoryHandle, prefix: string): Promise<void> => {
    for await (const entry of directory.values()) {
      if (entry.name.startsWith('.')) continue;
      if (entry.kind === 'directory') {
        await walk(entry as FileSystemDirectoryHandle, `${prefix}${entry.name}/`);
      } else if (entry.kind === 'file' && isMarkdownFileName(entry.name)) {
        files.push(`${prefix}${entry.name}`);
      }
    }
  };
  await walk(root, '');
  files.sort((a, b) => a.localeCompare(b));
  return files;
}

/** Read a root-relative file by walking directory segments. */
export async function readFileByPath(root: FileSystemDirectoryHandle, path: string): Promise<File> {
  const parts = path.split('/');
  if (parts.length === 0 || parts.some((part) => part === '' || part === '.' || part === '..')) {
    throw new DOMException('Invalid path', 'NotFoundError');
  }
  let directory = root;
  for (let index = 0; index < parts.length - 1; index += 1) {
    directory = await directory.getDirectoryHandle(parts[index]);
  }
  const handle = await directory.getFileHandle(parts[parts.length - 1]);
  return handle.getFile();
}
