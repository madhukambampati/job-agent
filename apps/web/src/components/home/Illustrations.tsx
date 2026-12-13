/** A neutral head-and-shoulders outline inside the photo frame, with head-height guides. */
export function PassportArt({ label }: { label: string }) {
  return (
    <svg role="img" aria-label={label} viewBox="0 0 70 90" className="h-full w-full">
      <rect width="70" height="90" rx="4" fill="#f1f5f9" />
      <circle cx="35" cy="36" r="15" fill="#cbd5e1" />
      <path d="M8 90 C10 66 22 58 35 58 C48 58 60 66 62 90Z" fill="#cbd5e1" />
      <line x1="4" y1="18" x2="66" y2="18" stroke="var(--brand)" strokeWidth="0.8" strokeDasharray="2 2" />
      <line x1="4" y1="54" x2="66" y2="54" stroke="var(--brand)" strokeWidth="0.8" strokeDasharray="2 2" />
    </svg>
  );
}
