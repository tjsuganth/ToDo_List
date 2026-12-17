export function SketchUnderline({ className = '' }: { className?: string }) {
  return (
    <svg
      className={`title-underline ${className}`.trim()}
      viewBox="0 0 200 10"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M2 6.5C30 2.5 58 8 92 4.5C124 1.5 158 7.5 198 3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <path
        d="M5 8.5C42 5.5 78 9.5 118 6.5C150 4.5 176 7.5 195 5.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="0.9"
        strokeLinecap="round"
        opacity="0.35"
      />
    </svg>
  );
}
