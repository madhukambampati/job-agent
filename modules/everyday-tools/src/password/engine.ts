/** Password generation with the browser's cryptographic random source and no modulo bias. */
export const SETS = {
  lower: "abcdefghijklmnopqrstuvwxyz",
  upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  digits: "0123456789",
  symbols: "!@#$%^&*()-_=+[]{};:,.<>/?~",
} as const;
export type SetName = keyof typeof SETS;
const AMBIGUOUS = /[Il1O0o|`'"]/g;

type Rand = (n: number) => Uint32Array;
const cryptoRand: Rand = (n) => crypto.getRandomValues(new Uint32Array(n));

/** Uniform integer in [0, max) by rejection sampling. */
export function randomInt(max: number, rand: Rand = cryptoRand): number {
  if (max <= 0 || max > 2 ** 32) throw new RangeError("max out of range");
  const limit = 2 ** 32 - (2 ** 32 % max);
  for (;;) { const [v] = rand(1); if (v < limit) return v % max; }
}

export interface Options { length: number; sets: SetName[]; avoidAmbiguous?: boolean }

/** A password with at least one character from every chosen set, shuffled uniformly. */
export function generate(o: Options, rand: Rand = cryptoRand): string {
  const pools = o.sets.map((s) => (o.avoidAmbiguous ? SETS[s].replace(AMBIGUOUS, "") : SETS[s]));
  if (!pools.length) throw new Error("Choose at least one kind of character.");
  if (o.length < pools.length || o.length > 256) throw new RangeError(`Length must be between ${pools.length} and 256.`);
  const all = pools.join("");
  const chars = pools.map((p) => p[randomInt(p.length, rand)]);
  while (chars.length < o.length) chars.push(all[randomInt(all.length, rand)]);
  for (let i = chars.length - 1; i > 0; i--) { const j = randomInt(i + 1, rand); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join("");
}

/** Entropy in bits of a random password of this length from this alphabet size. */
export function entropyBits(length: number, alphabet: number): number { return alphabet > 1 ? length * Math.log2(alphabet) : 0; }

export function alphabetSize(o: Omit<Options, "length">): number {
  return o.sets.reduce((n, s) => n + (o.avoidAmbiguous ? SETS[s].replace(AMBIGUOUS, "") : SETS[s]).length, 0);
}

export function strengthLabel(bits: number): string {
  return bits < 40 ? "Weak" : bits < 60 ? "Fair" : bits < 80 ? "Strong" : "Very strong";
}
