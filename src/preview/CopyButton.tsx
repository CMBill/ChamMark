import React from 'react';
import { copyText } from './clipboard';

const COPIED_RESET_MS = 1600;

type CopyButtonProps = {
  getText: () => string;
  label: string;
  failureMessage: string;
  onFailure: (message: string) => void;
};

function CopyIcon() {
  return (
    <svg
      className="md-copy-icon"
      viewBox="0 0 16 16"
      width="13"
      height="13"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="currentColor"
        d="M0 6.75C0 5.784.784 5 1.75 5h1.5a.75.75 0 0 1 0 1.5h-1.5a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h7.5a.25.25 0 0 0 .25-.25v-1.5a.75.75 0 0 1 1.5 0v1.5A1.75 1.75 0 0 1 9.25 16h-7.5A1.75 1.75 0 0 1 0 14.25Z"
      />
      <path
        fill="currentColor"
        d="M5 1.75C5 .784 5.784 0 6.75 0h7.5C15.216 0 16 .784 16 1.75v7.5A1.75 1.75 0 0 1 14.25 11h-7.5A1.75 1.75 0 0 1 5 9.25Zm1.75-.25a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h7.5a.25.25 0 0 0 .25-.25v-7.5a.25.25 0 0 0-.25-.25Z"
      />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      className="md-copy-icon"
      viewBox="0 0 16 16"
      width="13"
      height="13"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="currentColor"
        d="M13.78 4.22a.75.75 0 0 1 0 1.06l-7.25 7.25a.75.75 0 0 1-1.06 0L2.22 9.28a.751.751 0 0 1 .018-1.042.751.751 0 0 1 1.042-.018L6 10.94l6.72-6.72a.75.75 0 0 1 1.06 0Z"
      />
    </svg>
  );
}

export function CopyButton({ getText, label, failureMessage, onFailure }: CopyButtonProps) {
  const [copied, setCopied] = React.useState(false);
  const timerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = React.useRef(true);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  const handleClick = async () => {
    let text: string;
    try {
      text = getText();
    } catch {
      onFailure(failureMessage);
      return;
    }
    const ok = await copyText(text);
    if (!mountedRef.current) return;
    if (!ok) {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setCopied(false);
      onFailure(failureMessage);
      return;
    }
    setCopied(true);
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      if (mountedRef.current) setCopied(false);
    }, COPIED_RESET_MS);
  };

  const accessibleLabel = copied ? '已复制' : label;

  return (
    <button
      type="button"
      className="md-copy-button"
      data-copied={copied ? 'true' : undefined}
      aria-label={accessibleLabel}
      title={accessibleLabel}
      onClick={() => void handleClick()}
    >
      {copied ? <CheckIcon /> : <CopyIcon />}
    </button>
  );
}
