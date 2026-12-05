/**
 * Scientific calculator engine: a small recursive-descent parser and evaluator.
 * It never uses eval or Function, so typed input can only ever be arithmetic.
 *
 * Precedence, lowest to highest:
 *   + -            (left)
 *   * / and implicit multiplication ("2pi", "3(4)", "2sin(30)")   (left)
 *   unary + -      so -2^2 = -4, as on most scientific calculators
 *   ^              (right): 2^3^2 = 2^9
 *   postfix ! %    (5! = 120, 50% = 0.5)
 */

export type AngleMode = "deg" | "rad";

export interface EvalContext {
  angle: AngleMode;
  /** Value of `ans` (the previous result). */
  ans?: number;
}

export class CalcError extends Error {
  constructor(message: string, readonly position?: number) {
    super(message);
    this.name = "CalcError";
  }
}

type Tok =
  | { t: "num"; v: number; p: number }
  | { t: "id"; v: string; p: number }
  | { t: "op"; v: string; p: number }
  | { t: "end"; p: number };

const NORMALISE: Record<string, string> = { "×": "*", "·": "*", "÷": "/", "−": "-", "–": "-", "π": "pi", "√": "sqrt" };

export function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    let c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if (NORMALISE[c]) {
      const n = NORMALISE[c];
      if (/^[a-z]+$/.test(n)) out.push({ t: "id", v: n, p: i });
      else out.push({ t: "op", v: n, p: i });
      i++;
      continue;
    }
    if (/[0-9.]/.test(c)) {
      const start = i;
      while (i < src.length && /[0-9]/.test(src[i])) i++;
      if (src[i] === ".") {
        i++;
        while (i < src.length && /[0-9]/.test(src[i])) i++;
      }
      // Exponent only when "e"/"E" is followed by digits (so "2e" means 2 × e).
      if ((src[i] === "e" || src[i] === "E") && /^[+-]?[0-9]/.test(src.slice(i + 1, i + 3))) {
        i++;
        if (src[i] === "+" || src[i] === "-") i++;
        while (i < src.length && /[0-9]/.test(src[i])) i++;
      }
      const text = src.slice(start, i);
      if (text === "." || (text.match(/\./g)?.length ?? 0) > 1) throw new CalcError(`Invalid number "${text}"`, start);
      if (src[i] === ".") throw new CalcError("A number can only have one decimal point", i);
      out.push({ t: "num", v: Number(text), p: start });
      continue;
    }
    if (/[A-Za-z_]/.test(c)) {
      const start = i;
      while (i < src.length && /[A-Za-z0-9_]/.test(src[i])) i++;
      out.push({ t: "id", v: src.slice(start, i).toLowerCase(), p: start });
      continue;
    }
    if ("+-*/^!%(),".includes(c)) {
      out.push({ t: "op", v: c, p: i });
      i++;
      continue;
    }
    c = c === " " ? " " : c;
    throw new CalcError(`Unexpected character "${c}"`, i);
  }
  out.push({ t: "end", p: src.length });
  return out;
}

// ---------------------------------------------------------------- math helpers

const EPS = 1e-12;
const nearInt = (x: number) => Math.abs(x - Math.round(x)) < EPS * Math.max(1, Math.abs(x));

function isZeroOfSin(x: number, angle: AngleMode) {
  return angle === "deg" ? nearInt(x / 180) : nearInt(x / Math.PI);
}
function isZeroOfCos(x: number, angle: AngleMode) {
  return angle === "deg" ? nearInt((x - 90) / 180) : nearInt(x / Math.PI - 0.5);
}
const toRad = (x: number, angle: AngleMode) => (angle === "deg" ? (x * Math.PI) / 180 : x);
const fromRad = (x: number, angle: AngleMode) => (angle === "deg" ? (x * 180) / Math.PI : x);

/** Lanczos approximation (g = 7, n = 9), accurate to about 15 significant digits. */
const LANCZOS = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
  12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
export function gamma(z: number): number {
  if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gamma(1 - z));
  z -= 1;
  let x = LANCZOS[0];
  for (let i = 1; i < 9; i++) x += LANCZOS[i] / (z + i);
  const t = z + 7.5;
  return Math.sqrt(2 * Math.PI) * Math.pow(t, z + 0.5) * Math.exp(-t) * x;
}

export function factorial(n: number): number {
  if (Number.isInteger(n)) {
    if (n < 0) throw new CalcError("Factorial is not defined for negative integers");
    if (n > 170) throw new CalcError("Result is too large to represent");
    let r = 1;
    for (let i = 2; i <= n; i++) r *= i;
    return r;
  }
  if (n < 0 && nearInt(n)) throw new CalcError("Factorial is not defined for negative integers");
  return gamma(n + 1);
}

function requireInt(name: string, ...xs: number[]) {
  for (const x of xs) if (!Number.isInteger(x)) throw new CalcError(`${name} needs whole numbers`);
}

function nCr(n: number, r: number) {
  requireInt("nCr", n, r);
  if (n < 0 || r < 0 || r > n) throw new CalcError("nCr needs 0 ≤ r ≤ n");
  r = Math.min(r, n - r);
  let out = 1;
  for (let i = 1; i <= r; i++) out = (out * (n - r + i)) / i;
  return Math.round(out);
}

function nPr(n: number, r: number) {
  requireInt("nPr", n, r);
  if (n < 0 || r < 0 || r > n) throw new CalcError("nPr needs 0 ≤ r ≤ n");
  let out = 1;
  for (let i = 0; i < r; i++) out *= n - i;
  return out;
}

function gcd(a: number, b: number): number {
  requireInt("gcd", a, b);
  a = Math.abs(a); b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

interface Fn { min: number; max: number; run: (args: number[], ctx: EvalContext) => number; help: string }

const unary = (help: string, f: (x: number, ctx: EvalContext) => number): Fn => ({ min: 1, max: 1, help, run: ([x], ctx) => f(x, ctx) });

export const FUNCTIONS: Record<string, Fn> = {
  sin: unary("sine", (x, c) => (isZeroOfSin(x, c.angle) ? 0 : Math.sin(toRad(x, c.angle)))),
  cos: unary("cosine", (x, c) => (isZeroOfCos(x, c.angle) ? 0 : Math.cos(toRad(x, c.angle)))),
  tan: unary("tangent", (x, c) => {
    if (isZeroOfCos(x, c.angle)) throw new CalcError("tan is undefined at this angle");
    return isZeroOfSin(x, c.angle) ? 0 : Math.tan(toRad(x, c.angle));
  }),
  asin: unary("inverse sine", (x, c) => fromRad(Math.asin(x), c.angle)),
  acos: unary("inverse cosine", (x, c) => fromRad(Math.acos(x), c.angle)),
  atan: unary("inverse tangent", (x, c) => fromRad(Math.atan(x), c.angle)),
  sinh: unary("hyperbolic sine", Math.sinh),
  cosh: unary("hyperbolic cosine", Math.cosh),
  tanh: unary("hyperbolic tangent", Math.tanh),
  asinh: unary("inverse hyperbolic sine", Math.asinh),
  acosh: unary("inverse hyperbolic cosine", Math.acosh),
  atanh: unary("inverse hyperbolic tangent", Math.atanh),
  sqrt: unary("square root", Math.sqrt),
  cbrt: unary("cube root", Math.cbrt),
  root: { min: 2, max: 2, help: "root(x, n): n-th root", run: ([x, n]) => {
    if (n === 0) throw new CalcError("The 0th root is undefined");
    if (x < 0 && Number.isInteger(n) && Math.abs(n) % 2 === 1) return -Math.pow(-x, 1 / n);
    return Math.pow(x, 1 / n);
  } },
  exp: unary("e to the power x", Math.exp),
  ln: unary("natural logarithm", Math.log),
  log: { min: 1, max: 2, help: "log(x) base 10, log(x, b) base b", run: ([x, b]) => (b === undefined ? Math.log10(x) : Math.log(x) / Math.log(b)) },
  log2: unary("base-2 logarithm", Math.log2),
  abs: unary("absolute value", Math.abs),
  floor: unary("round down", Math.floor),
  ceil: unary("round up", Math.ceil),
  round: { min: 1, max: 2, help: "round(x) or round(x, digits)", run: ([x, d]) => {
    if (d === undefined) return Math.round(x);
    requireInt("round", d);
    const f = 10 ** d;
    return Math.round(x * f) / f;
  } },
  trunc: unary("drop the fractional part", Math.trunc),
  sign: unary("sign (-1, 0 or 1)", Math.sign),
  gamma: unary("gamma function", (x) => {
    if (x <= 0 && nearInt(x)) throw new CalcError("gamma is undefined at zero and negative integers");
    return gamma(x);
  }),
  ncr: { min: 2, max: 2, help: "combinations nCr(n, r)", run: ([n, r]) => nCr(n, r) },
  npr: { min: 2, max: 2, help: "permutations nPr(n, r)", run: ([n, r]) => nPr(n, r) },
  mod: { min: 2, max: 2, help: "remainder with the sign of the divisor", run: ([a, b]) => {
    if (b === 0) throw new CalcError("Division by zero");
    return ((a % b) + b) % b;
  } },
  gcd: { min: 2, max: 2, help: "greatest common divisor", run: ([a, b]) => gcd(a, b) },
  lcm: { min: 2, max: 2, help: "least common multiple", run: ([a, b]) => (a === 0 || b === 0 ? 0 : Math.abs(a * b) / gcd(a, b)) },
  min: { min: 1, max: Infinity, help: "smallest value", run: (xs) => Math.min(...xs) },
  max: { min: 1, max: Infinity, help: "largest value", run: (xs) => Math.max(...xs) },
  hypot: { min: 1, max: Infinity, help: "√(a² + b² + …)", run: (xs) => Math.hypot(...xs) },
};

export const CONSTANTS: Record<string, number> = { pi: Math.PI, e: Math.E, tau: 2 * Math.PI, phi: (1 + Math.sqrt(5)) / 2 };

// ---------------------------------------------------------------- parser

class Parser {
  private i = 0;
  constructor(private toks: Tok[], private ctx: EvalContext) {}

  private peek() { return this.toks[this.i]; }
  private next() { return this.toks[this.i++]; }
  private isOp(v: string) { const t = this.peek(); return t.t === "op" && t.v === v; }
  private expect(v: string) {
    const t = this.next();
    if (t.t !== "op" || t.v !== v) throw new CalcError(v === ")" ? "Missing closing bracket" : `Expected "${v}"`, t.p);
  }

  parse(): number {
    if (this.peek().t === "end") throw new CalcError("Enter an expression");
    const v = this.expr();
    const t = this.peek();
    if (t.t !== "end") {
      if (t.t === "op" && t.v === ")") throw new CalcError("Unmatched closing bracket", t.p);
      throw new CalcError("Missing operator", t.p);
    }
    return v;
  }

  private expr(): number {
    let v = this.term();
    while (this.isOp("+") || this.isOp("-")) {
      const op = this.next() as { v: string };
      const r = this.term();
      v = op.v === "+" ? v + r : v - r;
    }
    return v;
  }

  private startsPrimary() {
    const t = this.peek();
    return t.t === "id" || (t.t === "op" && t.v === "(");
  }

  private term(): number {
    let v = this.unary();
    for (;;) {
      if (this.isOp("*")) { this.next(); v *= this.unary(); }
      else if (this.isOp("/")) {
        const t = this.next();
        const r = this.unary();
        if (r === 0) throw new CalcError("Division by zero", t.p);
        v /= r;
      } else if (this.startsPrimary()) v *= this.unary();
      else if (this.peek().t === "num") throw new CalcError("Missing operator", this.peek().p);
      else return v;
    }
  }

  private unary(): number {
    if (this.isOp("-")) { this.next(); return -this.unary(); }
    if (this.isOp("+")) { this.next(); return this.unary(); }
    return this.power();
  }

  private power(): number {
    const base = this.postfix();
    if (this.isOp("^")) {
      const t = this.next();
      const exp = this.unary();
      if (base === 0 && exp < 0) throw new CalcError("Division by zero", t.p);
      return Math.pow(base, exp);
    }
    return base;
  }

  private postfix(): number {
    let v = this.primary();
    for (;;) {
      if (this.isOp("!")) { this.next(); v = factorial(v); }
      else if (this.isOp("%")) { this.next(); v /= 100; }
      else return v;
    }
  }

  private primary(): number {
    const t = this.next();
    if (t.t === "num") return t.v;
    if (t.t === "op" && t.v === "(") {
      if (this.isOp(")")) throw new CalcError("Empty brackets", t.p);
      const v = this.expr();
      this.expect(")");
      return v;
    }
    if (t.t === "id") {
      const fn = FUNCTIONS[t.v];
      if (fn) {
        if (!this.isOp("(")) {
          // Allow "sqrt 9" and "√9" without brackets for single-argument functions.
          if (fn.min === 1 && fn.max === 1 && this.peek().t !== "end") return fn.run([this.power()], this.ctx);
          throw new CalcError(`${t.v} needs brackets, e.g. ${t.v}(…)`, t.p);
        }
        this.next();
        const args: number[] = [];
        if (!this.isOp(")")) {
          args.push(this.expr());
          while (this.isOp(",")) { this.next(); args.push(this.expr()); }
        }
        this.expect(")");
        if (args.length < fn.min || args.length > fn.max) {
          const want = fn.min === fn.max ? `${fn.min}` : fn.max === Infinity ? `at least ${fn.min}` : `${fn.min} or ${fn.max}`;
          throw new CalcError(`${t.v} takes ${want} argument${want === "1" ? "" : "s"}`, t.p);
        }
        return fn.run(args, this.ctx);
      }
      if (t.v in CONSTANTS) return CONSTANTS[t.v];
      if (t.v === "ans") {
        if (this.ctx.ans === undefined) throw new CalcError("There is no previous answer yet", t.p);
        return this.ctx.ans;
      }
      throw new CalcError(`Unknown name "${t.v}"`, t.p);
    }
    if (t.t === "end") throw new CalcError("The expression ends too early", t.p);
    throw new CalcError(`Unexpected "${t.v}"`, t.p);
  }
}

/** Evaluates an expression. Throws CalcError with a plain-language message on any problem. */
export function evaluate(src: string, ctx: EvalContext = { angle: "deg" }): number {
  if (src.length > 2000) throw new CalcError("Expression is too long (2000 characters max)");
  const v = new Parser(tokenize(src), ctx).parse();
  if (Number.isNaN(v)) throw new CalcError("Result is undefined (outside the function's domain)");
  if (!Number.isFinite(v)) throw new CalcError("Result is too large to represent");
  return Object.is(v, -0) ? 0 : v;
}

/**
 * Formats a result to 12 significant digits, which hides binary floating-point noise
 * (0.1 + 0.2 shows 0.3) while keeping calculator-level precision.
 */
export function formatResult(x: number, digits = 12): string {
  if (!Number.isFinite(x)) throw new CalcError("Result is not a finite number");
  if (x === 0) return "0";
  const abs = Math.abs(x);
  if (abs >= 1e15 || abs < 1e-9) {
    const [m, e] = x.toExponential(digits - 1).split("e");
    return `${m.replace(/\.?0+$/, "")}e${e}`;
  }
  return String(Number(x.toPrecision(digits)));
}
