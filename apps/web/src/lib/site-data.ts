import { clearAllSiteData, collectSiteData, createBackup, getKV, inspectBackup, readBackup, restoreSiteData, validateBackupData, type BackupData } from "@platform/storage";
import { clearHandoff } from "@platform/core";
import { analyticsChoice, analyticsOptOutKey, setUsageConsent, usageConsentKey, usageDeclined } from "./analytics-choice";
import { careerKitLive } from "./products";
import { tNow } from "@/i18n";
import { getState, isEmptyWorkspace, serialize } from "./store";
import { pauseWorkspaceForRestore, REMEMBER_KEY, WORKSPACE_KEY } from "./workspace-storage";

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
  // Measurement preferences belong to this browser.
  delete data.localStorage[usageConsentKey];
  delete data.localStorage[analyticsOptOutKey];
  // The user asked for a backup, so include a workspace that is only in memory too.
  if (careerKitLive && !isEmptyWorkspace(getState())) data.kv[WORKSPACE_KEY] = serialize(getState());
  return createBackup(data, passphrase || undefined);
}

export { inspectBackup };
export { readBackup as reviewBackup };

/** Replaces this device's data with a backup. Returns whether it contained a careers workspace. */
export async function applyBackup(source: string | BackupData, passphrase?: string): Promise<{ hadWorkspace: boolean }> {
  const data = typeof source === "string" ? await readBackup(source, passphrase || undefined) : validateBackupData(source);
  const hadWorkspace = typeof data.kv[WORKSPACE_KEY] === "string";
  // Restoring is an explicit choice to put this data on the device, so a restored workspace is remembered.
  if (hadWorkspace) data.localStorage[REMEMBER_KEY] = "on";
  const resume = await pauseWorkspaceForRestore();
  try {
    const kv = await getKV();
    // Neither imported preferences nor the recovery journal can opt in.
    const declinedHere = localStorage.getItem(usageConsentKey) === usageDeclined;
    setUsageConsent(false);
    delete data.localStorage[usageConsentKey];
    if (declinedHere) data.localStorage[usageConsentKey] = usageDeclined;
    delete data.localStorage[analyticsOptOutKey];
    if (analyticsChoice() !== "default") data.localStorage[analyticsOptOutKey] = "1";
    await restoreSiteData(data, kv);
  } catch (error) {
    resume();
    throw error;
  }
  // Resume only by reloading and hydrating the restored workspace.
  return { hadWorkspace };
}
