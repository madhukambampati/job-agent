import type { Page } from "@playwright/test";
import { expect } from "./fixtures";

/** CI browsers may lack an AAC encoder. Accept only the specific, disclosed fallback. */
export async function confirmMp4Fallback(page: Page, studio = false) {
  const consent = page.getByRole("button", { name: "Use Opus audio in MP4", exact: true });
  const result = studio ? page.getByRole("button", { name: /^Download video-/ }) : page.getByRole("region", { name: /^Results?$/ });
  await expect(result.or(consent).first()).toBeVisible({ timeout: studio ? 75_000 : 60_000 });
  if (await consent.isVisible()) {
    await expect(result).toHaveCount(0);
    await expect(page.getByRole("alert")).toContainText("may play silently in QuickTime");
    await consent.click();
  }
}
