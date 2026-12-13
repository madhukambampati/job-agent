// Run from the repository root with node tests/e2e/render-toolkit-icons.mjs
// Compile the shell's vector mark for browsers and installable shortcuts.
import { readFile, writeFile } from "node:fs/promises";
import { chromium } from "@playwright/test";

const svg = await readFile("apps/web/src/components/shell/mark.svg", "utf8");
const browser = await chromium.launch({ channel: process.env.TOOLKIT_BROWSER_CHANNEL });
try {
  const page = await browser.newPage();
  for (const [path, size, scale] of [
    ["favicon.png", 64, 1],
    ["app-icon.png", 512, 1],
    ["icons/icon-192.png", 192, 1],
    ["icons/apple-touch-icon.png", 180, 0.9],
    ["icons/maskable-512.png", 512, 0.76],
  ]) {
    const raster = await page.evaluate(async ({ svg, size, scale }) => {
      const source = new Image();
      source.src = "data:image/svg+xml," + encodeURIComponent(svg);
      await source.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext("2d");
      if (scale < 1) {
        ctx.fillStyle = "#0f2040";
        ctx.fillRect(0, 0, size, size);
      }
      const margin = (size - size * scale) / 2;
      ctx.drawImage(source, margin, margin, size * scale, size * scale);
      return canvas.toDataURL().split(",")[1];
    }, { svg, size, scale });
    await writeFile("apps/web/public/" + path, Buffer.from(raster, "base64"));
  }
} finally {
  await browser.close();
}
