// Desktop bridge for the Tauri shell. The directory handle classes mirror the
// subset of FileSystemDirectoryHandle/FileSystemFileHandle that the preview
// uses, backed by root-scoped Rust commands instead of browser permissions.

import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { getCurrentWebview } from '@tauri-apps/api/webview';

export type TauriPickResult = { rootId: string; name: string };

export type TauriOpenFilePayload = {
  rootId: string;
  rootName: string;
  filePath: string;
};

type DirectoryEntry = {
  name: string;
  kind: 'file' | 'directory';
};

export function isTauriRuntime(): boolean {
  try {
    return isTauri();
  } catch {
    return false;
  }
}

class TauriFileHandle {
  readonly kind = 'file' as const;

  constructor(
    private readonly rootId: string,
    readonly name: string,
    private readonly segments: string[],
  ) {}

  async getFile(): Promise<File> {
    const data = await invoke<ArrayBuffer | number[]>('read_file', {
      rootId: this.rootId,
      path: this.segments.join('/'),
    });
    const bytes = data instanceof ArrayBuffer ? data : new Uint8Array(data).buffer;
    return new File([bytes], this.name);
  }

  async isSameEntry(other: FileSystemHandle): Promise<boolean> {
    return other === this;
  }

  async queryPermission(): Promise<PermissionState> {
    return 'granted';
  }

  async requestPermission(): Promise<PermissionState> {
    return 'granted';
  }
}

class TauriDirectoryHandle {
  readonly kind = 'directory' as const;

  constructor(
    private readonly rootId: string,
    readonly name: string,
    private readonly segments: string[] = [],
  ) {}

  async *values(): AsyncGenerator<FileSystemHandle> {
    const entries = await invoke<DirectoryEntry[]>('read_directory', {
      rootId: this.rootId,
      path: this.segments.join('/'),
    });
    for (const entry of entries) {
      const segments = [...this.segments, entry.name];
      yield entry.kind === 'directory'
        ? new TauriDirectoryHandle(this.rootId, entry.name, segments)
        : new TauriFileHandle(this.rootId, entry.name, segments);
    }
  }

  async getFileHandle(name: string): Promise<TauriFileHandle> {
    return new TauriFileHandle(this.rootId, name, [...this.segments, name]);
  }

  async getDirectoryHandle(name: string): Promise<TauriDirectoryHandle> {
    return new TauriDirectoryHandle(this.rootId, name, [...this.segments, name]);
  }

  async isSameEntry(other: FileSystemHandle): Promise<boolean> {
    return other === this;
  }

  async queryPermission(): Promise<PermissionState> {
    return 'granted';
  }

  async requestPermission(): Promise<PermissionState> {
    return 'granted';
  }
}

export async function pickTauriDirectory(): Promise<FileSystemDirectoryHandle | null> {
  const picked = await invoke<TauriPickResult | null>('pick_directory');
  if (!picked) return null;
  return new TauriDirectoryHandle(picked.rootId, picked.name) as unknown as FileSystemDirectoryHandle;
}

export function directoryHandleFromOpenFile(payload: TauriOpenFilePayload): FileSystemDirectoryHandle {
  return new TauriDirectoryHandle(payload.rootId, payload.rootName) as unknown as FileSystemDirectoryHandle;
}

export async function drainPendingOpenFiles(): Promise<TauriOpenFilePayload[]> {
  return invoke<TauriOpenFilePayload[]>('drain_pending_files');
}

export async function openDroppedFile(path: string): Promise<TauriOpenFilePayload> {
  return invoke<TauriOpenFilePayload>('open_dropped_file', { path });
}

export async function openExternalUrl(url: string): Promise<void> {
  await invoke('open_external', { url });
}

export async function listenOpenFileSignal(handler: () => void): Promise<UnlistenFn> {
  return listen('open-file', () => handler());
}

export async function listenFileDrop(handler: (paths: string[]) => void): Promise<UnlistenFn> {
  return getCurrentWebview().onDragDropEvent((event) => {
    if (event.payload.type === 'drop' && event.payload.paths.length > 0) {
      handler(event.payload.paths);
    }
  });
}
