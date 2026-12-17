import React from 'react';
import { readFileByPath } from '../files/directory';
import { resolveFromFile } from '../files/paths';

export type AssetEntry =
  | { status: 'loading' }
  | { status: 'loaded'; url: string }
  | { status: 'failed' };

/**
 * Per-file store for relative images. Elements register with an
 * IntersectionObserver; only when they come within one viewport of the scroll
 * viewport is the file read from the directory handle and turned into a blob
 * URL. Loaded URLs live until the store is disposed (file switch / unmount).
 */
export class AssetStore {
  private readonly directory: FileSystemDirectoryHandle;
  private readonly filePath: string;
  private entries = new Map<string, AssetEntry>();
  private listeners = new Set<() => void>();
  private observer: IntersectionObserver | null = null;
  private targets = new Map<Element, string>();
  private disposed = true;

  constructor(directory: FileSystemDirectoryHandle, filePath: string) {
    this.directory = directory;
    this.filePath = filePath;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  attach(root: HTMLElement): void {
    this.dispose();
    this.disposed = false;
    this.entries = new Map();
    this.targets = new Map();
    this.observer = new IntersectionObserver(
      (records) => {
        for (const record of records) {
          if (!record.isIntersecting) continue;
          const path = this.targets.get(record.target);
          this.observer?.unobserve(record.target);
          this.targets.delete(record.target);
          if (path) this.load(path);
        }
      },
      { root, rootMargin: '100% 0px' },
    );
  }

  dispose(): void {
    this.disposed = true;
    this.observer?.disconnect();
    this.observer = null;
    this.targets.clear();
    for (const entry of this.entries.values()) {
      if (entry.status === 'loaded') URL.revokeObjectURL(entry.url);
    }
    this.entries.clear();
  }

  /** Resolve a raw relative `src` from the current file to a root-relative path. */
  normalize(rawSrc: string): string | null {
    return resolveFromFile(this.filePath, rawSrc);
  }

  get(path: string): AssetEntry | undefined {
    return this.entries.get(path);
  }

  /** Watch `element`; when it approaches the viewport, load `path`. */
  observe(element: Element, path: string): () => void {
    if (this.disposed || !this.observer) return () => {};
    if (this.entries.has(path)) return () => {};
    this.targets.set(element, path);
    this.observer.observe(element);
    return () => {
      if (this.targets.get(element) === path) {
        this.targets.delete(element);
        this.observer?.unobserve(element);
      }
    };
  }

  load(path: string): void {
    if (this.disposed || this.entries.has(path)) return;
    const directory = this.directory;
    this.entries.set(path, { status: 'loading' });
    this.notify();
    void (async () => {
      try {
        const file = await readFileByPath(directory, path);
        if (this.disposed) return;
        const url = URL.createObjectURL(file);
        if (this.disposed) {
          URL.revokeObjectURL(url);
          return;
        }
        this.entries.set(path, { status: 'loaded', url });
        this.notify();
      } catch {
        if (this.disposed) return;
        this.entries.set(path, { status: 'failed' });
        this.notify();
      }
    })();
  }

  private notify(): void {
    for (const listener of Array.from(this.listeners)) listener();
  }
}

export const AssetStoreContext = React.createContext<AssetStore | null>(null);
