// Development-only in-memory directory handle backed by `/fixtures`.
// Enabled by `files/directory.ts` when running `vite` with `?fixture`.

const modules = import.meta.glob('/fixtures/**/*', { query: '?url', import: 'default' }) as Record<
  string,
  () => Promise<string>
>;

type FileNode = { kind: 'file'; name: string; load: () => Promise<string> };
type DirNode = { kind: 'directory'; name: string; children: Map<string, FileNode | DirNode> };

const root: DirNode = { kind: 'directory', name: 'fixtures', children: new Map() };

for (const [path, load] of Object.entries(modules)) {
  const relative = path.replace(/^\/fixtures\//, '');
  const parts = relative.split('/');
  let current = root;
  for (let index = 0; index < parts.length; index += 1) {
    const part = parts[index];
    const last = index === parts.length - 1;
    if (last) {
      current.children.set(part, { kind: 'file', name: part, load });
    } else {
      const existing = current.children.get(part);
      let directory: DirNode;
      if (existing && existing.kind === 'directory') {
        directory = existing;
      } else {
        directory = { kind: 'directory', name: part, children: new Map() };
        current.children.set(part, directory);
      }
      current = directory;
    }
  }
}

const notFound = (name: string) =>
  new DOMException(`A requested file or directory could not be found: ${name}`, 'NotFoundError');

function createFileHandle(node: FileNode): FileSystemFileHandle {
  const handle = {
    kind: 'file' as const,
    name: node.name,
    async getFile(): Promise<File> {
      const url = await node.load();
      const response = await fetch(url);
      if (!response.ok) throw notFound(node.name);
      return new File([await response.blob()], node.name);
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

function createDirectoryHandle(node: DirNode): FileSystemDirectoryHandle {
  const handle = {
    kind: 'directory' as const,
    name: node.name,
    async *values(): AsyncGenerator<FileSystemHandle> {
      for (const child of node.children.values()) {
        yield child.kind === 'file' ? createFileHandle(child) : createDirectoryHandle(child);
      }
    },
    async getFileHandle(name: string): Promise<FileSystemFileHandle> {
      const child = node.children.get(name);
      if (!child || child.kind !== 'file') throw notFound(name);
      return createFileHandle(child);
    },
    async getDirectoryHandle(name: string): Promise<FileSystemDirectoryHandle> {
      const child = node.children.get(name);
      if (!child || child.kind !== 'directory') throw notFound(name);
      return createDirectoryHandle(child);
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

export function createFixtureDirectory(): FileSystemDirectoryHandle {
  return createDirectoryHandle(root);
}
