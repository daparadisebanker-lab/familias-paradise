/**
 * The interface's few icons: inline stroke SVG, 2 px stroke at their drawn size, currentColor
 * (DESIGN_GUIDE §7). Decorative: the control around them carries the name.
 */

/** Back: a 16 px arrow pointing left, set before a link's label. */
export function BackArrow({ size = 16 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={(2 * 16) / size}
      strokeLinecap="square"
      className="shrink-0"
    >
      <path d="M14 8H3M7.5 3.5 3 8l4.5 4.5" />
    </svg>
  );
}

/** Microphone, drawn on a 20 px grid; the stroke stays 2 px at any size. */
export function MicIcon({ size = 20 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth={(2 * 20) / size}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="7" y="2" width="6" height="10" rx="3" />
      <path d="M4 9a6 6 0 0 0 12 0M10 15v3" />
    </svg>
  );
}
