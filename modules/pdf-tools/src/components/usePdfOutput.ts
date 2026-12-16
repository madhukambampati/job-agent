import { useCallback, useState } from "react";
import type { PdfResult } from "./pdf-list";

/**
 * Keep output only for the inputs that produced it. Use immutable state or primitive
 * values here (e.g. list.items, never the filtered array rebuilt on each render).
 * A new input snapshot invalidates the result before children render and gives
 * pending async setters their own identity, even if the user undoes the change.
 */
export function usePdfOutput<T>(inputs: readonly unknown[], empty: T) {
  const [{ source, value }, setState] = useState({ source: inputs, value: empty });
  if (source.length !== inputs.length || source.some((v, i) => !Object.is(v, inputs[i]))) {
    setState({ source: inputs, value: empty });
  }

  const setValue = useCallback((next: T) => {
    setState(current => current.source === source ? { source, value: next } : current);
  }, [source]);
  return [value, setValue] as const;
}

export function usePdfResults(inputs: readonly unknown[]) {
  const [results, setResults] = usePdfOutput<PdfResult[]>(inputs, []);
  const [error, setError] = usePdfOutput<string | null>(inputs, null);
  return { results, setResults, error, setError };
}
