const two = (n: number) => String(n).padStart(2, "0");
/** 1:02:03.45, dropping the hours when there are none. */
export function stopwatchText(ms: number): string {
  const c = Math.floor(ms / 10), h = Math.floor(c / 360000);
  return `${h ? `${h}:` : ""}${two(Math.floor(c / 6000) % 60)}:${two(Math.floor(c / 100) % 60)}.${two(c % 100)}`;
}
/** Whole seconds left, rounded up so the last second is shown until it is over. */
export function timerText(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600);
  return `${h ? `${h}:` : ""}${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
}
export function untilParts(ms: number): [days: number, hours: number, minutes: number, seconds: number] {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60];
}
