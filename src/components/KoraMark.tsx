interface KoraMarkProps {
  size?: number;
}

export function KoraMark({ size = 16 }: KoraMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M6.5 4.5V19.5"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M17.5 5.25L9.75 12L17.5 18.75"
        stroke="currentColor"
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="17.75" cy="12" r="1.5" fill="currentColor" />
    </svg>
  );
}
