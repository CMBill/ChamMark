/**
 * Copy plain text to the system clipboard.
 *
 * Tries the async Clipboard API first, then falls back to a hidden textarea
 * and `document.execCommand('copy')` for WebViews where the API is missing or
 * rejected.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.clipboard?.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the legacy copy path.
  }

  try {
    if (typeof document === 'undefined' || !document.body) return false;
    if (typeof document.execCommand !== 'function') return false;

    const active = document.activeElement;
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '0';
    textarea.style.left = '0';
    textarea.style.width = '1px';
    textarea.style.height = '1px';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    const copied = document.execCommand('copy');
    textarea.remove();
    if (active && typeof (active as HTMLElement).focus === 'function') {
      (active as HTMLElement).focus();
    }
    return copied;
  } catch {
    return false;
  }
}
