import { clearAllSiteData, collectSiteData, createBackup, getKV, inspectBackup, readBackup, restoreSiteData } from "@platform/storage";
import { clearHandoff } from "@platform/core";
import { tNow } from "@/i18n";
import { getState, isEmptyWorkspace, serialize } from "./store";
import { REMEMBER_KEY, WORKSPACE_KEY } from "./workspace-storage";

export async function clearEverything() {
  if (!window.confirm(tNow("data.confirmClear"))) return;
  await clearAllSiteData();
  clearHandoff();
  // Downloaded Private AI models are this site's data too.
  try { await caches?.delete("private-ai-models-v1"); } catch { /* unavailable */ }
  window.location.reload();
}

/** Builds a backup file of everything stored on this device, plus the open careers workspace. */
export async function buildBackup(passphrase?: string): Promise<string> {
  const data = await collectSiteData(await getKV());
  // The user asked for a backup, so include a workspace that is only in memory too.
  if (!isEmptyWorkspace(getState())) data.kv[WORKSPACE_KEY] = serialize(getState());
  return createBackup(data, passphrase || undefined);
}

export { inspectBackup };

/** Replaces this device's data with a backup. Returns whether it contained a careers workspace. */
export async function applyBackup(text: string, passphrase?: string): Promise<{ hadWorkspace: boolean }> {
  const data = await readBackup(text, passphrase || undefined);
  const hadWorkspace = typeof data.kv[WORKSPACE_KEY] === "string";
  // Restoring is an explicit choice to put this data on the device, so a restored workspace is remembered.
  if (hadWorkspace) data.localStorage[REMEMBER_KEY] = "on";
  await restoreSiteData(data, await getKV());
  return { hadWorkspace };
}
