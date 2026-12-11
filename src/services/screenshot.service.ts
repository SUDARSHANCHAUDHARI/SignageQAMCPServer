import { mkdir } from "fs/promises";
import { join, resolve, sep } from "path";
import type { Browser } from "playwright";
import type { CaptureScreenshotResult } from "../schemas/tool-schemas.js";
import { getEnv } from "../config/env.js";
import { isPublicHost } from "./header.service.js";

export async function captureScreenshot(
  url: string,
  width = 1920,
  height = 1080,
  outputPath?: string
): Promise<CaptureScreenshotResult> {
  const dir = resolve(getEnv().SCREENSHOTS_DIR);
  const targetUrl = new URL(url);

  if (!(await isPublicHost(targetUrl.hostname))) {
    return {
      success: false,
      filePath: "",
      dimensions: { width, height },
      error: "Local or private hostnames are not allowed",
    };
  }

  try {
    await mkdir(dir, { recursive: true });
  } catch {
    // directory may already exist
  }

  // outputPath is caller input: keep it inside SCREENSHOTS_DIR.
  const filename = outputPath ? resolve(dir, outputPath) : join(dir, `screenshot-${Date.now()}.png`);
  if (!filename.startsWith(dir + sep)) {
    return {
      success: false,
      filePath: "",
      dimensions: { width, height },
      error: "outputPath must be inside SCREENSHOTS_DIR",
    };
  }

  let browser: Browser | undefined;
  try {
    const { chromium } = await import("playwright");
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width, height }, serviceWorkers: "block" });

    // The page is untrusted: its subresources, iframes and fetches must reach public hosts only.
    await page.route("**/*", async (route) => {
      const u = new URL(route.request().url());
      const web = u.protocol === "http:" || u.protocol === "https:";
      if (web && !(await isPublicHost(u.hostname))) return route.abort("blockedbyclient");
      return route.continue();
    });

    const response = await page.goto(targetUrl.toString(), { waitUntil: "networkidle", timeout: 15000 });
    // Routes do not see redirect hops, so re-check every hop of the main navigation.
    // shortcut: subresource redirects to private hosts are not re-checked; add a pinning proxy if needed.
    for (let req = response?.request() ?? null; req; req = req.redirectedFrom()) {
      if (!(await isPublicHost(new URL(req.url()).hostname))) throw new Error("Redirect to a local or private host blocked");
    }
    await page.screenshot({ path: filename, fullPage: false });

    return { success: true, filePath: filename, dimensions: { width, height } };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, filePath: "", dimensions: { width, height }, error: message };
  } finally {
    await browser?.close().catch(() => {});
  }
}
