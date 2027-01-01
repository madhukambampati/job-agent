import { beginToolOperation } from "@platform/core";
import { useCallback, useEffect, useState } from "react";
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
  const [results, publish] = usePdfOutput<PdfResult[]>(inputs, []);
  const [issue, setIssue] = usePdfOutput<{ message: string; operation?: ReturnType<typeof beginToolOperation> } | null>(inputs, null);
  const setInputError = useCallback((message: string | null) => setIssue(message ? { message } : null), [setIssue]);
  const clearResults = () => publish([]);
  // Capture consent, connectivity and the current visit before starting work.
  // These setters belong to that attempt, even if another starts before it
  // resolves. Only the accepted result or error may settle its one-shot token.
  const beginExport = () => {
    const operation = beginToolOperation();
    setIssue(null);
    return {
      operation,
      setResults: (files: PdfResult[]) => publish(files.map((file, i) => i ? file : { ...file, operation })),
      setError: (message: string | null) => setIssue(message ? { message, operation } : null),
    };
  };
  useEffect(() => { issue?.operation?.failure(); }, [issue]);
  return { results, error: issue?.message ?? null, beginExport, clearResults, setInputError };
}
