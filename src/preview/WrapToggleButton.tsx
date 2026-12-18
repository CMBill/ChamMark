type WrapToggleButtonProps = {
  wrapped: boolean;
  onToggle: () => void;
  label: string;
};

function WrapIcon() {
  return (
    <svg
      className="md-wrap-icon"
      viewBox="1.5 3 13 11.5"
      width="14"
      height="14"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M2.5 4h11" />
      <path d="M2.5 8h8.5a2 2 0 1 1 0 4H8" />
      <path d="M10 10.5 8 12l2 1.5" />
      <path d="M2.5 12h3" />
    </svg>
  );
}

export function WrapToggleButton({ wrapped, onToggle, label }: WrapToggleButtonProps) {
  const title = `${wrapped ? '关闭' : '开启'}${label}自动换行`;

  return (
    <button
      type="button"
      className="md-wrap-button"
      aria-label={title}
      aria-pressed={wrapped}
      title={title}
      onClick={onToggle}
    >
      <WrapIcon />
    </button>
  );
}
