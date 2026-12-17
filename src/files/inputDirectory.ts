// Read-only directory handle built from a `<input type="file" webkitdirectory>`
// FileList. Used where the native `showDirectoryPicker` is missing or blocked
// (Firefox, Electron webviews, non-Chrome Chromium builds).

type InputFileNode = { kind: 'file'; name: string; file: File };
type InputDirNode = { kind: 'directory'; name: string; children: Map<string, InputFileNode | InputDirNode> };

const notFound = (name: string) =>
  new DOMException(`A requested file or directory could not be found: ${name}`, 'NotFoundError');

function createInputFileHandle(node: InputFileNode): FileSystemFileHandle {
  const handle = {
    kind: 'file' as const,
    name: node.name,
    async getFile(): Promise<File> {
      return node.file;
    },
    async queryPermission(): Promise<PermissionState> {
      return 'granted';
    },
    async requestPermission(): Promise<PermissionState> {
      return 'granted';
    },
  };
  return handle as unknown as FileSystemFileHandle;
}

function createInputDirectoryHandle(node: InputDirNode): FileSystemDirectoryHandle {
  const handle = {
    kind: 'directory' as const,
    name: node.name,
    async *values(): AsyncGenerator<FileSystemHandle> {
      for (const child of node.children.values()) {
        yield child.kind === 'file' ? createInputFileHandle(child) : createInputDirectoryHandle(child);
      }
    },
    async getFileHandle(name: string): Promise<FileSystemFileHandle> {
      const child = node.children.get(name);
      if (!child || child.kind !== 'file') throw notFound(name);
      return createInputFileHandle(child);
    },
    async getDirectoryHandle(name: string): Promise<FileSystemDirectoryHandle> {
      const child = node.children.get(name);
      if (!child || child.kind !== 'directory') throw notFound(name);
      return createInputDirectoryHandle(child);
    },
    async queryPermission(): Promise<PermissionState> {
      return 'granted';
    },
    async requestPermission(): Promise<PermissionState> {
      return 'granted';
    },
  };
  return handle as unknown as FileSystemDirectoryHandle;
}

/**
 * Turn files selected with `webkitdirectory` into an in-memory directory
 * handle. `webkitRelativePath` starts with the chosen folder's name, which is
 * stripped so paths are relative to the opened folder (like a native handle).
 */
export function createDirectoryHandleFromFiles(
  files: File[],
  fallbackRootName = '选择的文件夹',
): FileSystemDirectoryHandle {
  const entries = files.map((file) => ({
    file,
    path: (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name,
  }));
  const firstSegments = new Set(entries.map((entry) => entry.path.split('/')[0]));
  const commonRoot = entries.length > 0 && entries.every((entry) => entry.path.includes('/')) && firstSegments.size === 1
    ? entries[0].path.split('/')[0]
    : null;

  const root: InputDirNode = {
    kind: 'directory',
    name: commonRoot ?? fallbackRootName,
    children: new Map(),
  };

  for (const { file, path } of entries) {
    const parts = path.split('/').filter(Boolean);
    const relativeParts = commonRoot && parts[0] === commonRoot ? parts.slice(1) : parts;
    if (relativeParts.length === 0) continue;
    let directory = root;
    for (let index = 0; index < relativeParts.length - 1; index += 1) {
      const segment = relativeParts[index];
      const existing = directory.children.get(segment);
      let child: InputDirNode;
      if (existing && existing.kind === 'directory') {
        child = existing;
      } else {
        child = { kind: 'directory', name: segment, children: new Map() };
        directory.children.set(segment, child);
      }
      directory = child;
    }
    const name = relativeParts[relativeParts.length - 1];
    directory.children.set(name, { kind: 'file', name, file });
  }

  return createInputDirectoryHandle(root);
}

/**
 * Open the browser's folder chooser via a hidden directory input. Must be
 * called synchronously from a user gesture so the browser allows `click()`.
 * Resolves null when the user cancels.
 */
export function pickDirectoryInput(): Promise<FileSystemDirectoryHandle | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.webkitdirectory = true;
    input.setAttribute('webkitdirectory', '');
    input.style.display = 'none';
    let settled = false;
    const finish = (handle: FileSystemDirectoryHandle | null) => {
      if (settled) return;
      settled = true;
      input.removeEventListener('change', onChange);
      input.removeEventListener('cancel', onCancel);
      input.remove();
      resolve(handle);
    };
    const onChange = () => finish(createDirectoryHandleFromFiles(Array.from(input.files ?? [])));
    const onCancel = () => finish(null);
    input.addEventListener('change', onChange);
    input.addEventListener('cancel', onCancel);
    document.body.append(input);
    input.click();
  });
}
