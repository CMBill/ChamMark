// @vitest-environment happy-dom
import { afterEach, describe, expect, test, vi } from 'vitest';
import { copyText } from './clipboard';

const originalExecCommand = document.execCommand;

afterEach(() => {
  vi.unstubAllGlobals();
  document.execCommand = originalExecCommand;
  document.body.innerHTML = '';
});

describe('copyText', () => {
  test('uses the Clipboard API when available', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const exec = vi.fn(() => true);
    document.execCommand = exec;

    await expect(copyText('hello')).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith('hello');
    expect(exec).not.toHaveBeenCalled();
  });

  test('falls back to a hidden textarea when the Clipboard API rejects', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'));
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const exec = vi.fn(() => {
      const textarea = document.querySelector('textarea');
      expect(textarea?.value).toBe('alpha\nbeta');
      expect(document.activeElement).toBe(textarea);
      return true;
    });
    document.execCommand = exec;

    await expect(copyText('alpha\nbeta')).resolves.toBe(true);
    expect(exec).toHaveBeenCalledWith('copy');
    expect(document.querySelector('textarea')).toBeNull();
  });

  test('falls back when the Clipboard API is missing and reports failure', async () => {
    vi.stubGlobal('navigator', {});
    document.execCommand = vi.fn(() => false);

    await expect(copyText('nope')).resolves.toBe(false);
    expect(document.querySelector('textarea')).toBeNull();
  });
});
