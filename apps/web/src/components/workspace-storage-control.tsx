import { Link } from "@tanstack/react-router";
import { useT } from "@/i18n";
import { useSaveStatus } from "@/lib/store";
import { dismissMigrationNotice, setRemember, useWorkspacePersistence } from "@/lib/workspace-storage";

/** Says where the careers workspace is kept, and lets the user choose to remember it on this device. */
export function WorkspaceStorageControl() {
  const t = useT();
  const p = useWorkspacePersistence();
  const save = useSaveStatus();
  if (!p.ready) return null;
  return (
    <div className="mb-3 space-y-2">
      {p.migrated && (
        <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border border-amber-500/50 bg-amber-500/10 px-3 py-2 text-sm">
          <span>{t("workspace.migrated")}</span>
          <span className="flex gap-2">
            <button type="button" className="rounded-md px-2 py-1 font-semibold underline-offset-2 hover:underline" onClick={dismissMigrationNotice}>{t("workspace.keep")}</button>
            <button type="button" className="rounded-md px-2 py-1 font-semibold underline-offset-2 hover:underline" onClick={() => void setRemember(false)}>{t("workspace.stopAndDelete")}</button>
          </span>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <label className="flex items-center gap-2 font-medium">
          <input
            type="checkbox"
            className="accent-[var(--primary)]"
            checked={p.remember}
            disabled={!p.available}
            onChange={(e) => void setRemember(e.target.checked)}
          />
          {t("workspace.remember")}
        </label>
        <span className="text-muted-foreground">
          {save.kind !== "error" && t(!p.available ? "workspace.unavailable" : p.remember ? "workspace.saved" : "workspace.notSaved")}
          {" "}<Link to="/settings" className="underline underline-offset-2">{t("workspace.backupsLink")}</Link>
        </span>
      </div>
      {save.kind === "error" && <p role="alert" className="text-sm font-medium text-destructive">{save.message}</p>}
    </div>
  );
}
