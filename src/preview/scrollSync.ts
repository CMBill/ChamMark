export type ScrollMetrics = {
  scrollTop: number;
  scrollHeight: number;
  clientHeight: number;
};

const clampProgress = (progress: number): number => {
  if (!Number.isFinite(progress)) return 0;
  return Math.min(1, Math.max(0, progress));
};

export function scrollProgressOf(element: ScrollMetrics): number {
  const max = element.scrollHeight - element.clientHeight;
  if (max <= 0) return 0;
  return clampProgress(element.scrollTop / max);
}

export function scrollTopForProgress(element: ScrollMetrics, progress: number): number {
  const max = Math.max(0, element.scrollHeight - element.clientHeight);
  return clampProgress(progress) * max;
}

type Entry = {
  element: HTMLElement;
  expectedTop: number | null;
  onScroll: () => void;
};

type OnProgressChange = (progress: number) => void;

/**
 * Keeps multiple scroll containers (source and preview) at the same normalized
 * scroll progress. Programmatic scrolls are tagged with their resulting
 * scrollTop so their asynchronous scroll events are not treated as user input.
 */
export class ScrollSync {
  private entries = new Map<HTMLElement, Entry>();
  private progress: number;
  private pendingOrigin: HTMLElement | null = null;
  private frame: number | null = null;
  private resizeObserver: ResizeObserver | null = null;
  private onProgressChange: OnProgressChange | undefined;

  constructor(initialProgress = 0, onProgressChange?: OnProgressChange) {
    this.progress = clampProgress(initialProgress);
    this.onProgressChange = onProgressChange;
  }

  register(scroller: HTMLElement): () => void {
    if (!this.entries.has(scroller)) {
      const entry: Entry = {
        element: scroller,
        expectedTop: null,
        onScroll: () => this.handleScroll(entry),
      };
      this.entries.set(scroller, entry);
      scroller.addEventListener('scroll', entry.onScroll, { passive: true });
      this.observeResize(scroller);
      this.applyTo(entry);
    }
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      this.unregister(scroller);
    };
  }

  /** Re-apply the current progress after a layout change in either pane. */
  realign(): void {
    for (const entry of this.entries.values()) this.applyTo(entry);
  }

  private handleScroll(entry: Entry): void {
    if (entry.expectedTop !== null) {
      const expected = entry.expectedTop;
      entry.expectedTop = null;
      if (Math.abs(entry.element.scrollTop - expected) < 0.5) return;
    }
    const progress = scrollProgressOf(entry.element);
    if (progress !== this.progress) {
      this.progress = progress;
      this.onProgressChange?.(progress);
    }
    this.scheduleSync(entry.element);
  }

  private scheduleSync(origin: HTMLElement): void {
    this.pendingOrigin = origin;
    if (this.frame !== null) return;
    this.frame = scheduleFrame(() => {
      this.frame = null;
      const pendingOrigin = this.pendingOrigin;
      this.pendingOrigin = null;
      for (const entry of this.entries.values()) {
        if (entry.element !== pendingOrigin) this.applyTo(entry);
      }
    });
  }

  private applyTo(entry: Entry): void {
    const top = scrollTopForProgress(entry.element, this.progress);
    if (Math.abs(entry.element.scrollTop - top) < 0.5) return;
    entry.element.scrollTop = top;
    entry.expectedTop = entry.element.scrollTop;
  }

  private observeResize(scroller: HTMLElement): void {
    if (!this.resizeObserver) {
      if (typeof ResizeObserver !== 'function') return;
      this.resizeObserver = new ResizeObserver((observed) => {
        for (const record of observed) {
          const entry = this.entries.get(record.target as HTMLElement);
          if (entry) this.applyTo(entry);
        }
      });
    }
    this.resizeObserver.observe(scroller);
  }

  private unregister(scroller: HTMLElement): void {
    const entry = this.entries.get(scroller);
    if (!entry) return;
    if (entry.expectedTop === null) {
      const progress = scrollProgressOf(scroller);
      if (progress !== this.progress) {
        this.progress = progress;
        this.onProgressChange?.(progress);
      }
    }
    scroller.removeEventListener('scroll', entry.onScroll);
    this.entries.delete(scroller);
    this.resizeObserver?.unobserve(scroller);
    if (this.entries.size === 0) {
      this.resizeObserver?.disconnect();
      this.resizeObserver = null;
    }
  }
}

function scheduleFrame(callback: () => void): number {
  if (typeof globalThis.requestAnimationFrame === 'function') {
    return globalThis.requestAnimationFrame(callback);
  }
  return globalThis.setTimeout(callback, 0) as unknown as number;
}
