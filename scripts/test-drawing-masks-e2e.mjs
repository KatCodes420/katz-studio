import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { _electron } from "playwright";

const require = createRequire(import.meta.url);
const projectRoot = process.cwd();
const electronBinary = require("electron");

const workRoot = await fsp.mkdtemp(
  path.join(os.tmpdir(), "katz-drawing-masks-e2e-"),
);
const profileDir = path.join(workRoot, "isolated-profile");
const downloadDir = path.join(workRoot, "downloads");

await fsp.mkdir(downloadDir, { recursive: true });

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = address.port;
      server.close(error => error ? reject(error) : resolve(port));
    });
  });
}

console.log("KatZ Studio Drawing layer masks Electron E2E");
console.log(`Isolated test directory: ${workRoot}`);

let electronApp;
let passed = false;

const pageErrors = [];

async function captureDrawingExport(page, format, tag) {
  await page.evaluate(() => {
    if (!window.__katzDrawingExportCaptureInstalled) {
      const originalClick = HTMLAnchorElement.prototype.click;

      HTMLAnchorElement.prototype.click = function () {
        if (this.hasAttribute("download") && this.href.startsWith("blob:")) {
          const filename = this.download;
          const blobUrl = this.href;

          window.__katzDrawingExportBlob = fetch(blobUrl).then(async response => {
            if (!response.ok) {
              throw new Error(`Could not read exported Blob: HTTP ${response.status}`);
            }

            const blob = await response.blob();
            const bytes = new Uint8Array(await blob.arrayBuffer());
            let binary = "";
            const chunkSize = 0x8000;

            for (let offset = 0; offset < bytes.length; offset += chunkSize) {
              binary += String.fromCharCode(
                ...bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length)),
              );
            }

            return {
              filename,
              type: blob.type,
              size: blob.size,
              base64: btoa(binary),
            };
          });

          return;
        }

        return originalClick.call(this);
      };

      window.__katzDrawingExportCaptureInstalled = true;
    }

    window.__katzDrawingExportBlob = null;
  });

  await page.getByLabel("Export format").selectOption(format);

  const button = page.getByRole("button", { name: "Export", exact: true });
  await button.waitFor({ state: "visible", timeout: 20000 });
  assert.equal(await button.isDisabled(), false, `Export button is disabled: ${tag}`);

  await button.click();

  await page.waitForFunction(
    () => window.__katzDrawingExportBlob !== null,
    null,
    { timeout: 120000 },
  );

  const captured = await page.evaluate(
    async () => await window.__katzDrawingExportBlob,
  );

  assert.ok(captured.filename, `Export did not provide a filename: ${tag}`);

  const bytes = Buffer.from(captured.base64, "base64");
  assert.equal(bytes.length, captured.size, `Captured Blob size mismatch: ${tag}`);

  const destination = path.join(downloadDir, `${tag}-${captured.filename}`);
  await fsp.writeFile(destination, bytes);

  assert.ok(bytes.length > 44, `Export is unexpectedly small: ${captured.filename}`);

  console.log(
    `  Captured ${tag}: ${captured.filename} (${bytes.length} bytes, ${captured.type || "unknown MIME"})`,
  );

  return { path: destination, filename: captured.filename };
}

try {
  assert.ok(
    fs.existsSync(path.join(projectRoot, "dist", "index.html")),
    "Production renderer is missing. Run npm run build first.",
  );

  const port = await getFreePort();

  electronApp = await _electron.launch({
    executablePath: electronBinary,
    args: [projectRoot, "--no-sandbox"],
    env: {
      ...process.env,
      KATZ_API_PORT: String(port),
      KATZ_STUDIO_VAULT_E2E: "1",
      KATZ_STUDIO_VAULT_E2E_DIR: profileDir,
    },
    timeout: 120000,
  });

  const page = await electronApp.firstWindow();
  page.setDefaultTimeout(20000);
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.waitForLoadState("domcontentloaded").catch(() => {});
  await page.locator("main.editor-layout").waitFor({
    state: "visible",
    timeout: 30000,
  });

  const canvas = page.locator("svg.canvas-svg");
  await canvas.waitFor({ state: "visible" });

  console.log("\n[1/5] Creating a rectangle layer");
  await page.getByRole("button", {
    name: "Rectangle",
    exact: true,
  }).click();

  const initialBox = await canvas.boundingBox();
  assert.ok(initialBox && initialBox.width > 100 && initialBox.height > 100);

  const rectangleStart = {
    x: initialBox.x + initialBox.width * 0.25,
    y: initialBox.y + initialBox.height * 0.25,
  };
  const rectangleEnd = {
    x: initialBox.x + initialBox.width * 0.72,
    y: initialBox.y + initialBox.height * 0.72,
  };

  await page.mouse.move(rectangleStart.x, rectangleStart.y);
  await page.mouse.down();
  await page.mouse.move(rectangleEnd.x, rectangleEnd.y, { steps: 12 });
  await page.mouse.up();

  await page.getByRole("button", {
    name: "Add layer mask",
    exact: true,
  }).waitFor({ state: "visible", timeout: 20000 });

  console.log("  PASS Rectangle created and selected");

  console.log("\n[2/5] Adding and painting a non-destructive mask");
  await page.getByRole("button", {
    name: "Add layer mask",
    exact: true,
  }).click();

  await page.getByRole("button", {
    name: "Paint mask",
    exact: true,
  }).waitFor({ state: "visible" });

  await page.getByRole("button", {
    name: "Paint mask",
    exact: true,
  }).click();

  const paintBox = await canvas.boundingBox();
  assert.ok(paintBox);

  const paintStart = {
    x: paintBox.x + paintBox.width * 0.36,
    y: paintBox.y + paintBox.height * 0.45,
  };
  const paintEnd = {
    x: paintBox.x + paintBox.width * 0.60,
    y: paintBox.y + paintBox.height * 0.45,
  };

  await page.mouse.move(paintStart.x, paintStart.y);
  await page.mouse.down();
  await page.mouse.move(paintEnd.x, paintEnd.y, { steps: 16 });
  await page.mouse.up();

  const liveMask = page.locator(
    'svg.canvas-svg mask[id^="katz-layer-mask-"]',
  );
  await liveMask.waitFor({ state: "attached" });

  await page.waitForFunction(() => {
    const mask = document.querySelector(
      'svg.canvas-svg mask[id^="katz-layer-mask-"]',
    );
    return Boolean(mask?.querySelector("polyline"));
  }, null, { timeout: 15000 });

  assert.equal(await liveMask.locator("polyline").count(), 1);
  assert.equal(
    await liveMask.locator("polyline").getAttribute("stroke"),
    "black",
    "Hide brush should create a black mask stroke",
  );

  console.log("  PASS Mask created and live black brush stroke rendered");

  console.log("\n[3/5] Verifying undo and redo");
  await page.locator('button[aria-label="Undo"]').click();

  await page.waitForFunction(() => {
    const mask = document.querySelector(
      'svg.canvas-svg mask[id^="katz-layer-mask-"]',
    );
    return Boolean(mask) && !mask.querySelector("polyline, circle");
  }, null, { timeout: 15000 });

  console.log("  PASS One undo removes the completed mask stroke");

  await page.locator('button[aria-label="Redo"]').click();

  await page.waitForFunction(() => {
    const mask = document.querySelector(
      'svg.canvas-svg mask[id^="katz-layer-mask-"]',
    );
    return Boolean(mask?.querySelector("polyline"));
  }, null, { timeout: 15000 });

  console.log("  PASS Redo restores the mask stroke");

  console.log("\n[4/5] Verifying SVG export");
  const svgExport = await captureDrawingExport(
    page,
    "svg",
    "drawing-with-mask",
  );

  const exportedSvg = await fsp.readFile(svgExport.path, "utf8");

  assert.match(exportedSvg, /<mask\b/, "SVG export is missing its mask definition");
  assert.match(
    exportedSvg,
    /mask="url\(#katz-layer-mask-/,
    "SVG layer is not connected to its mask",
  );
  assert.match(
    exportedSvg,
    /<polyline[^>]*stroke="black"/,
    "SVG export is missing the black hide stroke",
  );

  console.log("  PASS SVG export contains the mask, layer reference and hide stroke");

  console.log("\n[5/5] Verifying PNG export");
  const pngExport = await captureDrawingExport(
    page,
    "png",
    "drawing-with-mask",
  );

  const png = await fsp.readFile(pngExport.path);
  assert.equal(
    png.toString("hex", 0, 8),
    "89504e470d0a1a0a",
    "Invalid PNG signature",
  );

  console.log("  PASS PNG export produced a valid PNG file");

  assert.deepEqual(
    pageErrors,
    [],
    `Renderer JavaScript errors occurred:\n${pageErrors.join("\n")}`,
  );

  console.log("  PASS PNG export produced a valid PNG file");
  console.log("\nPASS: Drawing layer mask Electron E2E completed.");
  console.log(`SVG: ${svgExport.path}`);
  console.log(`PNG: ${pngExport.path}`);

  passed = true;
} finally {
  if (electronApp) {
    await electronApp.close().catch(error => {
      console.error("Electron shutdown warning:", error.message);
    });
  }

  if (passed) {
    await fsp.rm(workRoot, { recursive: true, force: true });
    console.log("Isolated Electron profile and test downloads cleaned up.");
  } else {
    console.error("\nE2E did not pass. Isolated test data retained at:");
    console.error(workRoot);
  }
}
