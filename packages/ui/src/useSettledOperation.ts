import { beginToolOperation } from "@platform/core";
import { useLayoutEffect, useMemo } from "react";

type Outcome = "success" | "failure" | null;

/**
 * Start from an actual edit. A calculator supplies its outcome on the next
 * committed render. An asynchronous tool calls finish in its current-job
 * callback. Empty, cancelled and superseded results have no outcome.
 * Only the two fixed outcomes can cross this boundary.
 */
export function useSettledOperation(outcome?: Outcome) {
  const operation = useMemo(() => {
    let action: ReturnType<typeof beginToolOperation> | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;

    function cancel() {
      clearTimeout(timer);
      timer = undefined;
      action = undefined;
    }
    function change() {
      cancel();
      const next = beginToolOperation();
      action = next.active ? next : undefined;
    }
    function finish(result: Outcome) {
      if (!action) return;
      if (!result) return cancel();
      if (timer !== undefined) return;
      const current = action;
      timer = setTimeout(() => {
        if (action !== current) return;
        cancel();
        if (result === "success") current.success();
        else current.failure();
      }, 1200);
    }
    return { change, finish, cancel };
  }, []);

  useLayoutEffect(() => operation.cancel, [operation]);
  useLayoutEffect(() => {
    if (outcome !== undefined) operation.finish(outcome);
  });
  return operation;
}
