/** Decorative artwork for the studio cards. Drawn in code (no stock images), hidden from screen readers. */

export function MountainArt() {
  return (
    <svg aria-hidden viewBox="0 0 120 90" className="h-full w-full">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--secondary)" /><stop offset="1" stopColor="var(--card)" /></linearGradient>
        <linearGradient id="peak" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--brand)" /><stop offset="1" stopColor="var(--navy)" /></linearGradient>
      </defs>
      <rect x="4" y="4" width="112" height="82" rx="10" fill="url(#sky)" />
      <circle cx="90" cy="24" r="8" fill="var(--warning)" />
      <path d="M4 76 L38 34 L56 54 L74 28 L116 76 V76 a10 10 0 0 1 -10 10 H14 a10 10 0 0 1 -10 -10Z" fill="url(#peak)" />
      <path d="M38 34 L45 43 L40 42 L35 47 L31 43Z M74 28 L82 39 L76 37 L71 42 L67 37Z" fill="#fff" opacity="0.85" />
    </svg>
  );
}

export function TypeArt() {
  return (
    <svg aria-hidden viewBox="0 0 120 90" className="h-full w-full">
      <rect x="14" y="12" width="92" height="66" rx="6" fill="#fff" stroke="#14b8a6" strokeWidth="2" strokeDasharray="5 4" />
      {[[14, 12], [106, 12], [14, 78], [106, 78]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="4.5" fill="#fff" stroke="#0f766e" strokeWidth="2" />)}
      <text x="60" y="58" textAnchor="middle" fontSize="34" fontWeight="700" fill="#134e4a" fontFamily="system-ui, sans-serif">Aa</text>
    </svg>
  );
}

export function FilmArt() {
  return (
    <svg aria-hidden viewBox="0 0 120 90" className="h-full w-full">
      <rect x="8" y="14" width="104" height="62" rx="10" fill="var(--navy)" />
      {[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={16 + i * 16} y="18" width="8" height="5" rx="1" fill="var(--brand)" />)}
      {[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={16 + i * 16} y="67" width="8" height="5" rx="1" fill="var(--brand)" />)}
      <rect x="16" y="28" width="88" height="34" rx="4" fill="var(--primary)" />
      <path d="M54 36 L70 45 L54 54Z" fill="#fff" />
    </svg>
  );
}

export function MicArt() {
  return (
    <svg aria-hidden viewBox="0 0 120 90" className="h-full w-full">
      {[10, 18, 26, 34, 86, 94, 102, 110].map((x, i) => <rect key={x} x={x - 2} y={45 - [8, 16, 10, 20, 20, 10, 16, 8][i]! / 2} width="4" height={[8, 16, 10, 20, 20, 10, 16, 8][i]} rx="2" fill="var(--brand)" />)}
      <rect x="47" y="10" width="26" height="44" rx="13" fill="var(--navy)" />
      {[18, 26, 34, 42].map((y) => <line key={y} x1="51" y1={y} x2="69" y2={y} stroke="var(--primary)" strokeWidth="2" />)}
      <path d="M40 40 a20 20 0 0 0 40 0" fill="none" stroke="var(--navy)" strokeWidth="4" strokeLinecap="round" />
      <line x1="60" y1="60" x2="60" y2="76" stroke="var(--navy)" strokeWidth="4" />
      <line x1="48" y1="78" x2="72" y2="78" stroke="var(--navy)" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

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
