/** Percentage questions people actually ask. Null when the answer is undefined (division by zero). */
export const percentOf = (p: number, x: number) => (p / 100) * x;
export const whatPercent = (x: number, y: number) => (y === 0 ? null : (x / y) * 100);
export const change = (from: number, to: number) => (from === 0 ? null : ((to - from) / Math.abs(from)) * 100);
export const applyChange = (x: number, p: number) => x * (1 + p / 100);
/** The original value before a p% increase (or decrease, with negative p) that gave `result`. */
export const reverse = (result: number, p: number) => (p === -100 ? null : result / (1 + p / 100));
/** Percentage points between two percentages, as opposed to percent change. */
export const points = (a: number, b: number) => b - a;
