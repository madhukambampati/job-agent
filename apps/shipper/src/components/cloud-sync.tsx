import { useEffect, useRef } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useSession } from "@/lib/auth-client";
import { getState, hydrate, isEmptyWorkspace, onLocalChange, serialize, setSyncStatus } from "@/lib/store";

/** Keeps the in-memory workspace in sync with the signed-in user's copy in Shipper Cloud. */
export function CloudSync() {
  const { data: session, isPending } = useSession();
  const userId = session?.user?.id ?? null;
  const remote = useQuery(api.workspace.get, userId ? {} : "skip");
  const save = useMutation(api.workspace.save);
  const loadedFor = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSent = useRef<string>("");

  useEffect(() => {
    if (isPending) return;
    if (!userId) {
      if (loadedFor.current) hydrate(null);
      loadedFor.current = null;
      setSyncStatus({ kind: "guest" });
      return;
    }
    if (remote === undefined) {
      if (loadedFor.current !== userId) setSyncStatus({ kind: "loading" });
      return;
    }
    if (remote === null || loadedFor.current === userId) return;
    loadedFor.current = userId;
    if (remote.data) {
      hydrate(remote.data);
      lastSent.current = remote.data;
      setSyncStatus({ kind: "saved", at: remote.updatedAt });
    } else if (!isEmptyWorkspace(getState())) {
      // First sign-in: keep what the user built as a guest.
      const data = serialize();
      lastSent.current = data;
      setSyncStatus({ kind: "saving" });
      save({ data })
        .then((at) => setSyncStatus({ kind: "saved", at }))
        .catch((e: unknown) => setSyncStatus({ kind: "error", message: e instanceof Error ? e.message : "Couldn't save to Shipper Cloud." }));
    } else {
      setSyncStatus({ kind: "saved", at: Date.now() });
    }
  }, [isPending, userId, remote, save]);

  useEffect(() => {
    return onLocalChange(() => {
      if (!userId || loadedFor.current !== userId) return;
      if (timer.current) clearTimeout(timer.current);
      setSyncStatus({ kind: "saving" });
      timer.current = setTimeout(() => {
        const data = serialize();
        if (data === lastSent.current) {
          setSyncStatus({ kind: "saved", at: Date.now() });
          return;
        }
        lastSent.current = data;
        save({ data })
          .then((at) => setSyncStatus({ kind: "saved", at }))
          .catch((e: unknown) => setSyncStatus({ kind: "error", message: e instanceof Error ? e.message : "Couldn't save to Shipper Cloud." }));
      }, 700);
    });
  }, [userId, save]);

  return null;
}
