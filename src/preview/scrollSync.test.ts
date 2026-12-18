import { describe, expect, test } from 'vitest';
import { ScrollSync, scrollProgressOf, scrollTopForProgress } from './scrollSync';

class FakeScroller {
  scrollHeight: number;
  clientHeight: number;
  scrollTop = 0;
  private listeners = new Set<() => void>();

  constructor(scrollHeight: number, clientHeight: number) {
    this.scrollHeight = scrollHeight;
    this.clientHeight = clientHeight;
  }

  addEventListener(type: string, listener: () => void) {
    if (type === 'scroll') this.listeners.add(listener);
  }

  removeEventListener(type: string, listener: () => void) {
    if (type === 'scroll') this.listeners.delete(listener);
  }

  scrollTo(top: number) {
    this.scrollTop = top;
    for (const listener of this.listeners) listener();
  }

  asElement(): HTMLElement {
    return this as unknown as HTMLElement;
  }
}

const flushFrame = () => new Promise((resolve) => setTimeout(resolve, 5));

describe('scroll progress helpers', () => {
  test('returns zero when there is nothing to scroll', () => {
    expect(scrollProgressOf({ scrollTop: 50, scrollHeight: 100, clientHeight: 100 })).toBe(0);
    expect(scrollTopForProgress({ scrollTop: 0, scrollHeight: 100, clientHeight: 100 }, 0.5)).toBe(0);
  });

  test('normalizes and clamps progress across different scroll ranges', () => {
    expect(scrollProgressOf({ scrollTop: 50, scrollHeight: 300, clientHeight: 100 })).toBe(0.25);
    expect(scrollProgressOf({ scrollTop: 500, scrollHeight: 300, clientHeight: 100 })).toBe(1);
    expect(scrollTopForProgress({ scrollTop: 0, scrollHeight: 500, clientHeight: 100 }, 0.25)).toBe(100);
    expect(scrollTopForProgress({ scrollTop: 0, scrollHeight: 500, clientHeight: 100 }, 2)).toBe(400);
  });
});

describe('ScrollSync', () => {
  test('applies the initial progress when a scroller registers', () => {
    const preview = new FakeScroller(1100, 100);
    const sync = new ScrollSync(0.5);
    sync.register(preview.asElement());
    expect(preview.scrollTop).toBe(500);
  });

  test('syncs scroll progress between source and preview', async () => {
    const preview = new FakeScroller(1100, 100);
    const source = new FakeScroller(2100, 100);
    const changes: number[] = [];
    const sync = new ScrollSync(0, (progress) => changes.push(progress));
    sync.register(preview.asElement());
    sync.register(source.asElement());

    preview.scrollTo(500);
    await flushFrame();
    expect(source.scrollTop).toBe(1000);
    expect(changes).toEqual([0.5]);

    source.scrollTo(500);
    await flushFrame();
    expect(preview.scrollTop).toBe(250);
    expect(changes).toEqual([0.5, 0.25]);
  });

  test('restores progress when a view mounts after mode switching', async () => {
    const preview = new FakeScroller(1100, 100);
    const source = new FakeScroller(2100, 100);
    const sync = new ScrollSync();
    sync.register(preview.asElement());
    preview.scrollTo(750);

    const unregister = sync.register(source.asElement());
    expect(source.scrollTop).toBe(1500);
    unregister();

    preview.scrollTo(250);
    await flushFrame();
    const remounted = new FakeScroller(2100, 100);
    sync.register(remounted.asElement());
    expect(remounted.scrollTop).toBe(500);
  });
});
