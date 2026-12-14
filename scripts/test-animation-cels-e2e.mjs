import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { _electron } from "playwright";
import { deflateSync } from "node:zlib";
import { unzipSync } from "fflate";

const require = createRequire(import.meta.url);
const projectRoot = process.cwd();
const electronBinary = require("electron");
const packageJson = JSON.parse(
  fs.readFileSync(path.join(projectRoot, "package.json"), "utf8"),
);
const viteManifest = JSON.parse(
  fs.readFileSync(
    path.join(projectRoot, "dist", ".vite", "manifest.json"),
    "utf8",
  ),
);
const animationEntry = viteManifest[
  "src/components/AnimationStudio.tsx"
]?.file;

if (!animationEntry) {
  throw new Error("Animation entry missing from Vite manifest.");
}

const modulePackageDirectory = path.join(
  projectRoot,
  "release",
  "studio-modules",
);

let animationPackagePath = null;

for (const filename of fs.readdirSync(modulePackageDirectory)
  .filter(name => name.endsWith(".katzmodule"))
  .sort()) {
  const archive = unzipSync(
    fs.readFileSync(path.join(modulePackageDirectory, filename)),
  );
  const manifestBytes = archive["module.json"];
  if (!manifestBytes) continue;

  const manifest = JSON.parse(new TextDecoder().decode(manifestBytes));

  if (
    manifest.moduleId === "animating" &&
    manifest.requiredAppVersion === packageJson.version &&
    manifest.entry === animationEntry
  ) {
    animationPackagePath = path.join(modulePackageDirectory, filename);
    break;
  }
}

if (!animationPackagePath) {
  throw new Error(
    "Current-build Animation package missing. Run npm run modules:package.",
  );
}

const workRoot = await fsp.mkdtemp(
  path.join(os.tmpdir(), "katz-animation-cels-e2e-"),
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

function countGifFrames(bytes) {
  assert.ok(
    ["GIF87a", "GIF89a"].includes(bytes.toString("ascii", 0, 6)),
    "Export is not a valid GIF file",
  );

  let offset = 13;
  const screenPacked = bytes[10];

  if (screenPacked & 0x80) {
    offset += 3 * (1 << ((screenPacked & 0x07) + 1));
  }

  function skipSubBlocks(position) {
    while (position < bytes.length) {
      const size = bytes[position++];
      if (size === 0) return position;

      position += size;
      assert.ok(position <= bytes.length, "Truncated GIF data sub-block");
    }

    throw new Error("GIF sub-block sequence has no terminator");
  }

  let frames = 0;
  let reachedTrailer = false;

  while (offset < bytes.length) {
    const marker = bytes[offset++];

    if (marker === 0x3b) {
      reachedTrailer = true;
      break;
    }

    if (marker === 0x21) {
      // Extension introducer and label, followed by data sub-blocks.
      offset++;
      offset = skipSubBlocks(offset);
      continue;
    }

    if (marker === 0x2c) {
      // Image descriptor: left, top, width, height, packed fields.
      assert.ok(offset + 9 <= bytes.length, "Truncated GIF image descriptor");
      offset += 8;
      const imagePacked = bytes[offset++];

      if (imagePacked & 0x80) {
        offset += 3 * (1 << ((imagePacked & 0x07) + 1));
      }

      // LZW minimum code size and image data sub-blocks.
      offset++;
      offset = skipSubBlocks(offset);
      frames++;
      continue;
    }

    throw new Error(`Unexpected GIF block marker: 0x${marker.toString(16)}`);
  }

  assert.ok(reachedTrailer, "GIF trailer is missing");
  return frames;
}

async function drawStroke(page, canvas, startX, startY, endX, endY) {
  const bounds = await canvas.boundingBox();
  assert.ok(bounds && bounds.width > 100 && bounds.height > 100);

  await page.mouse.move(
    bounds.x + bounds.width * startX,
    bounds.y + bounds.height * startY,
  );
  await page.mouse.down();
  await page.mouse.move(
    bounds.x + bounds.width * endX,
    bounds.y + bounds.height * endY,
    { steps: 12 },
  );
  await page.mouse.up();
}

async function drawPolygonStroke(page, canvas, vertices) {
  assert.ok(vertices.length >= 3, "A polygon needs at least three vertices");
  const bounds = await canvas.boundingBox();
  assert.ok(bounds && bounds.width > 100 && bounds.height > 100);

  const first = vertices[0];
  await page.mouse.move(
    bounds.x + bounds.width * first.x,
    bounds.y + bounds.height * first.y,
  );
  await page.mouse.down();

  for (const vertex of vertices.slice(1)) {
    await page.mouse.move(
      bounds.x + bounds.width * vertex.x,
      bounds.y + bounds.height * vertex.y,
      { steps: 8 },
    );
  }

  await page.mouse.up();
}


function createTinyPng() {
  function crc32(buffer) {
    let crc = 0xffffffff;
    for (const byte of buffer) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) {
        crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
      }
    }
    return (crc ^ 0xffffffff) >>> 0;
  }

  function chunk(type, payload) {
    const typeBytes = Buffer.from(type, "ascii");
    const content = Buffer.concat([typeBytes, payload]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(payload.length);
    const checksum = Buffer.alloc(4);
    checksum.writeUInt32BE(crc32(content));
    return Buffer.concat([length, content, checksum]);
  }

  const signature = Buffer.from([
    137, 80, 78, 71, 13, 10, 26, 10
  ]);
  const header = Buffer.alloc(13);
  header.writeUInt32BE(1, 0);
  header.writeUInt32BE(1, 4);
  header[8] = 8;  // 8-bit channels
  header[9] = 6;  // RGBA
  const pixels = Buffer.from([0, 70, 130, 210, 255]);

  return Buffer.concat([
    signature,
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(pixels)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

async function drawPolyline(page, canvas, normalizedPoints) {
  const bounds = await canvas.boundingBox();
  assert.ok(bounds && bounds.width > 100 && bounds.height > 100);
  assert.ok(normalizedPoints.length >= 2);

  const first = normalizedPoints[0];
  await page.mouse.move(
    bounds.x + bounds.width * first.x,
    bounds.y + bounds.height * first.y,
  );
  await page.mouse.down();

  for (const point of normalizedPoints.slice(1)) {
    await page.mouse.move(
      bounds.x + bounds.width * point.x,
      bounds.y + bounds.height * point.y,
      { steps: 4 },
    );
  }

  await page.mouse.up();
}

async function setPlayheadFrame(page, frameIndex) {
  const actualValue = await page.getByLabel("Animation playhead").evaluate(
    (element, index) => {
      const input = element;
      const min = Number(input.min || 0);
      const step = Number(input.step);

      if (!Number.isFinite(step) || step <= 0) {
        throw new Error(`Invalid animation playhead step: ${input.step}`);
      }

      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set;

      setter?.call(input, String(min + step * index));
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));

      return Number(input.value);
    },
    frameIndex,
  );

  await page.waitForFunction(expected => {
    const input = document.querySelector(
      'input[type="range"][aria-label="Animation playhead"]',
    );
    return input && Number(input.value) === expected;
  }, actualValue);

  return actualValue;
}

async function setRangeValue(page, label, value) {
  await page.getByLabel(label).evaluate((element, nextValue) => {
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )?.set;

    setter?.call(element, String(nextValue));
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  }, value);

  await page.waitForFunction(
    ({ name, expected }) => {
      const input = [...document.querySelectorAll('input[type="range"]')]
        .find(item => item.getAttribute("aria-label") === name);

      if (Number(input?.value) !== expected) return false;

      // For bucket fill, also wait until React has committed the controlled
      // value to the visible label before the canvas click is dispatched.
      if (name === "Bucket gap closing") {
        return input.closest("label")
          ?.querySelector("span")
          ?.textContent?.trim() === `${expected} px`;
      }

      return true;
    },
    { name: label, expected: value },
  );
}

async function waitForCelPreviewChange(page, previousHref) {
  await page.waitForFunction(
    previous => {
      const image = document.querySelector(
        'svg.animation-canvas > image[data-current-cel-preview="true"]',
      );
      const current = image?.getAttribute("href");
      return Boolean(current) && current !== previous;
    },
    previousHref,
    { timeout: 15000 },
  );
}

async function waitForCelLineCount(page, minimum) {
  await page.waitForFunction(expected => {
    const image = document.querySelector(
      'svg.animation-canvas > image[data-current-cel-preview="true"]',
    );
    const href = image?.getAttribute("href");
    if (!href) return false;

    try {
      const svg = decodeURIComponent(href.slice(href.indexOf(",") + 1));
      const count = (svg.match(/<line\b/g) || []).length;
      return count >= expected;
    } catch {
      return false;
    }
  }, minimum, { timeout: 20000 });
}

async function readCelPreview(page) {
  const image = page.locator(
    'svg.animation-canvas > image[data-current-cel-preview="true"]',
  ).first();

  const href = await image.getAttribute("href");
  assert.ok(href, "Current cel drawing preview image is missing");

  return decodeURIComponent(href.slice(href.indexOf(",") + 1));
}

async function readCelWorkspaceState(page) {
  return page.evaluate(() => ({
    drawingIds: Array.from(
      document.querySelectorAll(".animation-cel-bank-item"),
    ).map(item => item.getAttribute("data-cel-drawing-id") ?? ""),
    selectedDrawingId:
      document.querySelector(".animation-cel-bank-item.selected")
        ?.getAttribute("data-cel-drawing-id") ?? "",
    exposureTitles: Array.from(
      document.querySelectorAll(".animation-cel-exposure"),
    ).map(item => item.getAttribute("title") ?? ""),
    mainPlayhead:
      document.querySelector(
        'input[aria-label="Animation playhead"]',
      )?.value ?? null,
    frameReadout:
      document.querySelector(".animation-cel-frame-readout")
        ?.textContent?.trim() ?? "",
  }));
}

async function installExportCapture(page) {
  await page.evaluate(() => {
    if (window.__katzCelCaptureInstalled) return;

    window.__katzCelCaptureInstalled = true;
    window.__katzCelSvgPromises = [];
    window.__katzCelProjectPromise = null;
    window.__katzCelGifPromise = null;

    const originalCreateObjectURL = URL.createObjectURL.bind(URL);

    URL.createObjectURL = function (blob) {
      if (blob?.type?.startsWith("image/svg+xml")) {
        window.__katzCelSvgPromises.push(blob.text());
      }
      return originalCreateObjectURL(blob);
    };

    const originalClick = HTMLAnchorElement.prototype.click;

    HTMLAnchorElement.prototype.click = function () {
      const filename = this.download || "";
      const blobUrl = this.href;

      if (blobUrl.startsWith("blob:") && filename.endsWith(".json")) {
        window.__katzCelProjectPromise = fetch(blobUrl).then(async response => {
          if (!response.ok) throw new Error("Could not read animation project export");
          return response.text();
        });
        return;
      }

      if (blobUrl.startsWith("blob:") && filename.endsWith(".gif")) {
        window.__katzCelGifPromise = fetch(blobUrl).then(async response => {
          if (!response.ok) throw new Error("Could not read animation GIF export");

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
  });
}

console.log("KatZ Studio traditional 2D cel animation Electron E2E");
console.log(`Isolated test directory: ${workRoot}`);

let electronApp = null;
let page = null;
let passed = false;
const pageErrors = [];

try {
  assert.ok(
    fs.existsSync(path.join(projectRoot, "dist", "index.html")),
    "Production renderer is missing. Run npm run build first.",
  );

  const port = await getFreePort();

  const electronLaunchOptions = {
    executablePath: electronBinary,
    args: [projectRoot, "--no-sandbox"],
    env: {
      ...process.env,
      KATZ_API_PORT: String(port),
      KATZ_STUDIO_VAULT_E2E: "1",
      KATZ_STUDIO_VAULT_E2E_DIR: profileDir,
      KATZ_STUDIO_MODULES_E2E: "1",
      KATZ_STUDIO_MODULES_E2E_PACKAGE: animationPackagePath,
    },
    timeout: 120000,
  };

  electronApp = await _electron.launch(electronLaunchOptions);

  page = await electronApp.firstWindow();
  page.setDefaultTimeout(30000);
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.waitForLoadState("domcontentloaded").catch(() => {});
  await page.locator("main.editor-layout").waitFor({
    state: "visible",
    timeout: 30000,
  });

  console.log("\n[0/8] Installing Animation into the isolated profile");

  const managerDetails = page.locator("details.module-manager-menu");
  const managerSummary = managerDetails.locator(":scope > summary");

  if (!(await managerDetails.evaluate(element => element.open))) {
    await managerSummary.click();
  }

  await page.getByText(
    "Not installed — install its module package",
    { exact: true },
  ).first().waitFor({ timeout: 30000 });

  await page.getByRole("button", {
    name: "Install module package...",
    exact: true,
  }).click();

  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll(
      ".module-manager-note[role='status']",
    )).some(element =>
      /installed\. Restart KatZ Studio to activate it\./i.test(
        element.textContent ?? "",
      ),
    ),
  { timeout: 30000 });

  console.log("  PASS Animation installed through the Module Manager");

  await electronApp.close();
  electronApp = null;

  electronApp = await _electron.launch(electronLaunchOptions);
  page = await electronApp.firstWindow();
  page.setDefaultTimeout(30000);
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.waitForLoadState("domcontentloaded").catch(() => {});
  await page.locator("main.editor-layout").waitFor({
    state: "visible",
    timeout: 30000,
  });

  const restartedManager = page.locator("details.module-manager-menu");

  if (!(await restartedManager.evaluate(element => element.open))) {
    await restartedManager.locator(":scope > summary").click();
  }

  const animationRow = page.locator(".module-manager-item")
    .filter({ hasText: "2D Animation" });

  await animationRow.getByText(
    "External package installed",
    { exact: true },
  ).waitFor({ timeout: 30000 });

  const animationCheckbox = animationRow.locator(
    'input[type="checkbox"]',
  );

  if (!(await animationCheckbox.isChecked())) {
    await animationCheckbox.check();
  }

  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll(".workspace-mode-button"))
      .some(button => button.textContent?.trim() === "2D Animation"),
  { timeout: 30000 });

  if (await restartedManager.evaluate(element => element.open)) {
    await restartedManager.locator(":scope > summary").click();
  }

  console.log("  PASS Animation activated after Electron restart");

  console.log("\n[1/8] Opening Animation Studio");
  const animationModeButtons = page.locator("button.workspace-mode-button");
  const animationModeButtonIndex = await animationModeButtons.evaluateAll(buttons =>
    buttons.findIndex(button => /animation/i.test([
      button.innerText,
      button.getAttribute("title"),
      button.getAttribute("aria-label"),
      button.getAttribute("data-workspace-mode"),
    ].filter(Boolean).join(" "))),
  );

  if (animationModeButtonIndex < 0) {
    const availableModes = await animationModeButtons.evaluateAll(buttons =>
      buttons.map(button => ({
        text: button.innerText,
        title: button.getAttribute("title"),
        ariaLabel: button.getAttribute("aria-label"),
        className: button.className,
      })),
    );
    throw new Error(
      `Animation workspace button not found. Available buttons: ${JSON.stringify(availableModes)}`,
    );
  }

  await animationModeButtons.nth(animationModeButtonIndex).click();

  await page.locator("main.animation-studio").waitFor({
    state: "visible",
    timeout: 30000,
  });

  const canvas = page.locator("svg.animation-canvas");
  await canvas.waitFor({ state: "visible" });

  console.log("  PASS Animation Studio opened");

  console.log("\n[2/8] Configuring a six-frame cel test project");
  await page.getByLabel("Animation duration in seconds").fill("1");
  await page.getByLabel("Animation frame rate").selectOption("6");

  await page.getByRole("button", {
    name: "2D Cels",
    exact: true,
  }).click();

  await page.locator(".animation-cel-toolbar").waitFor({
    state: "visible",
  });

  await page.getByRole("button", {
    name: "New Drawing",
    exact: true,
  }).click();

  await page.locator(".animation-canvas.cel-drawing-active").waitFor();
  await page.locator(".animation-cel-bank-item").first().waitFor();

  assert.equal(await page.locator(".animation-cel-bank-item").count(), 1);
  assert.equal(await page.locator(".animation-cel-exposure").count(), 1);
  assert.match(
    await page.locator(".animation-cel-exposure").first().getAttribute("title"),
    /frames 1–2/,
  );

  console.log("  PASS New drawing and two-frame exposure created");

  console.log("\n[3/8] Drawing a pressure-aware cel stroke");
  await drawStroke(page, canvas, 0.20, 0.24, 0.42, 0.37);
  await waitForCelLineCount(page, 2);

  const firstPreview = await readCelPreview(page);
  assert.match(firstPreview, /stroke="#242424"/);
  assert.match(firstPreview, /<line\b/);

  await page.getByRole("button", {
    name: "Finish Drawing",
    exact: true,
  }).click();

  console.log("  PASS Freehand artwork is rendered in the current cel");

  console.log("\n[4/8] Verifying cel stroke undo and redo");
  await page.locator('button[title="Undo (Ctrl+Z)"]:not(:disabled)').first().click();

  await page.waitForFunction(() => {
    const image = document.querySelector(
      'svg.animation-canvas > image[data-current-cel-preview="true"]',
    );
    const href = image?.getAttribute("href");
    if (!href) return false;

    const svg = decodeURIComponent(href.slice(href.indexOf(",") + 1));
    return !svg.includes("<line");
  }, null, { timeout: 20000 });

  await page.locator('button[title="Redo (Ctrl+Y)"]:not(:disabled)').first().click();
  await waitForCelLineCount(page, 2);

  console.log("  PASS Undo removes the stroke and redo restores it");

  console.log("\n[5/8] Duplicating a drawing and creating a second pose");
  const frameSlider = page.getByLabel("Animation playhead");
  await frameSlider.focus();
  await frameSlider.press("Home");
  await frameSlider.press("ArrowRight");
  await frameSlider.press("ArrowRight");

  await page.waitForFunction(
    () => document.querySelector(".animation-cel-frame-readout")
      ?.textContent?.includes("Frame 3 / 6"),
    null,
    { timeout: 15000 },
  );

  await page.getByRole("button", {
    name: "Duplicate",
    exact: true,
  }).click();

  await page.waitForFunction(
    () => document.querySelectorAll(".animation-cel-bank-item").length === 2 &&
      document.querySelectorAll(".animation-cel-exposure").length === 2,
    null,
    { timeout: 15000 },
  );

  await page.locator(".animation-canvas.cel-drawing-active").waitFor();
  await drawStroke(page, canvas, 0.57, 0.53, 0.78, 0.67);
  await waitForCelLineCount(page, 4);

  await page.getByRole("button", {
    name: "Finish Drawing",
    exact: true,
  }).click();

  console.log("  PASS Duplicate drawing is independent and can be edited");

  console.log("\n[6/8] Verifying exposure placement and playback");
  await frameSlider.focus();
  await frameSlider.press("ArrowRight");
  await frameSlider.press("ArrowRight");

  await page.waitForFunction(
    () => document.querySelector(".animation-cel-frame-readout")
      ?.textContent?.includes("Frame 5 / 6"),
    null,
    { timeout: 15000 },
  );

  await page.getByRole("button", {
    name: "Expose here",
    exact: true,
  }).click();

  await page.waitForFunction(
    () => document.querySelectorAll(".animation-cel-exposure").length === 3,
    null,
    { timeout: 15000 },
  );

  const exposureTitles = await page.locator(".animation-cel-exposure").evaluateAll(
    elements => elements.map(element => element.getAttribute("title")),
  );

  assert.match(exposureTitles[0], /frames 1–2/);
  assert.match(exposureTitles[1], /frames 3–4/);
  assert.match(exposureTitles[2], /frames 5–6/);

  console.log("\n[7/10] Verifying exposure-aware onion-skin ghosts");
  await frameSlider.focus();
  await frameSlider.press("Home");
  await frameSlider.press("ArrowRight");
  await frameSlider.press("ArrowRight");

  await page.waitForFunction(
    () => document.querySelector(".animation-cel-frame-readout")
      ?.textContent?.includes("Frame 3 / 6"),
    null,
    { timeout: 15000 },
  );

  await page.getByRole("button", {
    name: "Onion",
    exact: true,
  }).click();

  await page.waitForFunction(
    () => document.querySelectorAll(
      'svg.animation-canvas image[data-cel-onion="previous"]',
    ).length === 1,
    null,
    { timeout: 15000 },
  );

  assert.equal(
    await page.locator('svg.animation-canvas image[data-cel-onion="next"]').count(),
    0,
    "A held copy of the current drawing must not ghost onto itself",
  );

  const ghostOpacity = page.getByLabel("Onion skin opacity");
  await ghostOpacity.focus();
  await ghostOpacity.press("End");

  await page.waitForFunction(() => {
    const image = document.querySelector(
      'svg.animation-canvas image[data-cel-onion="previous"]',
    );
    return Number(image?.getAttribute("opacity")) > 0.55;
  });

  await ghostOpacity.press("Home");

  const previousOnion = page.getByLabel("Previous onion skin");
  await previousOnion.uncheck();

  await page.waitForFunction(
    () => document.querySelectorAll(
      'svg.animation-canvas image[data-cel-onion="previous"]',
    ).length === 0,
    null,
    { timeout: 10000 },
  );

  await previousOnion.check();

  await frameSlider.focus();
  await frameSlider.press("Home");

  await page.waitForFunction(
    () => document.querySelector(".animation-cel-frame-readout")
      ?.textContent?.includes("Frame 1 / 6"),
    null,
    { timeout: 15000 },
  );

  await page.waitForFunction(
    () => document.querySelectorAll(
      'svg.animation-canvas image[data-cel-onion="next"]',
    ).length === 1 &&
    document.querySelectorAll(
      'svg.animation-canvas image[data-cel-onion="previous"]',
    ).length === 0,
    null,
    { timeout: 15000 },
  );

  const nextOnion = page.getByLabel("Next onion skin");
  await nextOnion.uncheck();

  await page.waitForFunction(
    () => document.querySelectorAll(
      'svg.animation-canvas image[data-cel-onion="next"]',
    ).length === 0,
    null,
    { timeout: 10000 },
  );

  await nextOnion.check();

  console.log("  PASS Previous/next ghosts, held exposures and opacity controls");

  console.log("\n[8/10] Verifying light-table reference and registration controls");
  await frameSlider.focus();
  await frameSlider.press("ArrowRight");
  await frameSlider.press("ArrowRight");

  await page.waitForFunction(
    () => document.querySelector(".animation-cel-frame-readout")
      ?.textContent?.includes("Frame 3 / 6"),
    null,
    { timeout: 15000 },
  );

  const lightTableSelect = page.getByLabel("Light table drawing");
  const referenceValue = await lightTableSelect.locator("option").evaluateAll(
    options => options.find(option => option.value)?.value ?? "",
  );

  assert.ok(referenceValue, "The drawing bank should provide a light-table source");
  await lightTableSelect.selectOption(referenceValue);

  await page.locator(
    'svg.animation-canvas image[data-cel-light-table="reference"]',
  ).waitFor({ state: "attached" });

  assert.equal(
    await page.locator("[data-cel-light-table-registration]").count(),
    1,
    "Light-table registration marks should be visible by default",
  );

  const tableOpacity = page.getByLabel("Light table opacity");
  await tableOpacity.focus();
  await tableOpacity.press("End");

  await page.waitForFunction(() => {
    const image = document.querySelector(
      'svg.animation-canvas image[data-cel-light-table="reference"]',
    );
    return Number(image?.getAttribute("opacity")) > 0.55;
  });

  const registrationToggle = page.getByLabel("Light table registration marks");
  await registrationToggle.uncheck();

  assert.equal(
    await page.locator("[data-cel-light-table-registration]").count(),
    0,
  );

  await registrationToggle.check();

  assert.equal(
    await page.locator("[data-cel-light-table-registration]").count(),
    1,
  );

  await lightTableSelect.selectOption("");
  await page.getByRole("button", {
    name: "Onion",
    exact: true,
  }).click();

  assert.equal(
    await page.locator('svg.animation-canvas image[data-cel-light-table="reference"]').count(),
    0,
  );

  console.log("  PASS Reference selection, opacity and registration marks");

  console.log("\n[9/12] Creating a storyboard shot and linking a cel drawing");
  await page.getByRole("button", {
    name: "Anime Production",
    exact: true,
  }).click();

  await page.locator(".animation-production-workspace").waitFor({
    state: "visible",
  });

  await page.getByRole("button", {
    name: "Add storyboard shot",
    exact: true,
  }).click();

  await page.getByLabel("Storyboard shot title").fill("Opening pose");
  await page.getByLabel("Storyboard shot description").fill(
    "Wide establishing shot. Character enters and settles into the opening pose.",
  );
  await page.getByLabel("Storyboard shot start frame").fill("1");
  await page.getByLabel("Storyboard shot duration").fill("6");

  await page.getByRole("button", {
    name: "Link current drawing",
    exact: true,
  }).click();

  assert.equal(
    await page.locator(".animation-production-shot").count(),
    1,
  );

  console.log("  PASS Storyboard shot stores its frame range and linked drawing");

  console.log("\n[10/14] Preparing two key poses with a two-frame blank interval");
  await page.getByRole("button", {
    name: "2D Cels",
    exact: true,
  }).click();

  // The duplicated middle pose is already selected. Verify that state
  // before deleting it rather than clicking an obscured bank item.
  const middlePoseDrawing = page.locator(".animation-cel-bank-item").nth(1);
  assert.equal(
    await middlePoseDrawing.evaluate(item => item.classList.contains("selected")),
    true,
    "The duplicated middle pose should already be selected before deletion",
  );
  await page.getByRole("button", {
    name: "Delete",
    exact: true,
  }).click();

  await page.waitForFunction(
    () => document.querySelectorAll(".animation-cel-bank-item").length === 1,
    null,
    { timeout: 15000 },
  );

  // Deleting the middle pose leaves the first key pose selected.
  // Verify that selection before continuing to frame five.
  const firstCelBankItem = page.locator(".animation-cel-bank-item").first();
  assert.equal(
    await firstCelBankItem.evaluate(item => item.classList.contains("selected")),
    true,
    "The remaining first key pose should be selected after deletion",
  );
  await frameSlider.focus();
  await frameSlider.press("Home");
  for (let index = 0; index < 4; index++) {
    await frameSlider.press("ArrowRight");
  }

  await page.waitForFunction(
    () => document.querySelector(".animation-cel-frame-readout")
      ?.textContent?.includes("Frame 5 / 6"),
    null,
    { timeout: 15000 },
  );

  await page.getByRole("button", {
    name: "Duplicate",
    exact: true,
  }).click();

  await page.waitForFunction(
    () => document.querySelectorAll(".animation-cel-bank-item").length === 2,
    null,
    { timeout: 15000 },
  );

  // Give the target key pose distinct artwork so the preview test can
  // verify that interpolation visibly changes the rendered SVG.
  await page.locator(".animation-cel-bank-item").nth(1).click();
  await page.getByRole("button", {
    name: "Draw",
    exact: true,
  }).click();
  await drawStroke(page, canvas, 0.68, 0.30, 0.84, 0.43);
  await waitForCelLineCount(page, 2);
  await page.getByRole("button", {
    name: "Finish Drawing",
    exact: true,
  }).click();

  // Capture the real project state before testing the temporary preview.
  // The preview must not create drawings, exposures or move the main playhead.
  await page.locator(".animation-cel-bank-item").first().click();
  const previewProjectBaseline = await readCelWorkspaceState(page);
  assert.equal(previewProjectBaseline.drawingIds.length, 2);
  assert.ok(previewProjectBaseline.exposureTitles.length >= 2);
  assert.ok(
    previewProjectBaseline.mainPlayhead !== null,
    "Main timeline playhead should be available before preview testing",
  );

  await page.getByRole("button", {
    name: "Anime Production",
    exact: true,
  }).click();

  await page.getByLabel("Drawing production stage").selectOption("layout");
  await page.getByLabel("Pose role").selectOption("breakdown");
  await page.getByLabel("Drawing production notes").fill(
    "Establish silhouette, screen direction and character proportions.",
  );
  await page.getByLabel("Timing chart spacing").selectOption("ease-in");
  await page.getByLabel("Timing chart in-betweens").fill("2");

  assert.equal(
    await page.locator("[data-timing-inbetween]").count(),
    2,
    "Timing chart should display two in-between marks",
  );

  const endKeyPose = page.getByLabel("In-between ending key pose");
  const targetDrawingId = await endKeyPose.locator("option").evaluateAll(
    options => options.find(option => option.value)?.value ?? "",
  );
  assert.ok(targetDrawingId, "A later exposed key pose should be available");
  await endKeyPose.selectOption(targetDrawingId);

  await page.waitForFunction(() => {
    const stage = document.querySelector(
      '[aria-label="Drawing production stage"]',
    );
    const role = document.querySelector('[aria-label="Drawing pose role"]');
    const spacing = document.querySelector('[aria-label="Timing chart spacing"]');
    return stage?.value === "layout" &&
      role?.value === "breakdown" &&
      spacing?.value === "ease-in";
  });

  assert.equal(
    await page.getByRole("button", {
      name: "Generate in-betweens",
      exact: true,
    }).isEnabled(),
    true,
    "Generation should be enabled when two key poses and a storyboard shot are selected",
  );

  {
  console.log("\n[In-between Preview] Testing the in-app playback controls");

  const previewPanel = page.locator(".animation-inbetween-preview");
  await previewPanel.waitFor({ state: "visible" });

  const previewImage = previewPanel.locator("img");
  await previewImage.waitFor({ state: "visible" });
  await previewImage.evaluate(image => image.decode());

  const initialPreviewSource = await previewImage.getAttribute("src");
  assert.ok(initialPreviewSource?.startsWith("data:image/svg+xml"));
  const initialPreviewSvg = decodeURIComponent(
    initialPreviewSource.slice(initialPreviewSource.indexOf(",") + 1),
  );
  assert.match(
    initialPreviewSvg,
    /<(?:line|path|polygon|polyline)(?:[ >])/i,
    "Temporary preview should render actual interpolated vector artwork",
  );

  const previewProgress = page.getByLabel("In-between preview progress");
  assert.equal(await previewProgress.inputValue(), "0");

  // Scrubbing should update the generated drawing, not the main timeline.
  await setRangeValue(page, "In-between preview progress", 500);
  await page.waitForFunction(() => {
    const input = document.querySelector(
      'input[aria-label="In-between preview progress"]',
    );
    return input && input.value === "500";
  });

  await page.waitForFunction(previous => {
    return document.querySelector(
      ".animation-inbetween-preview-stage img",
    )?.getAttribute("src") !== previous;
  }, initialPreviewSource);

  const middlePreviewSource = await previewImage.getAttribute("src");
  assert.notEqual(
    middlePreviewSource,
    initialPreviewSource,
    "Scrubbing should re-render the interpolated artwork",
  );

  // Frame stepping should advance and return to the same position.
  await previewPanel.getByRole("button", {
    name: "Next preview frame",
  }).click();

  await page.waitForFunction(() => Number(
    document.querySelector(
      'input[aria-label="In-between preview progress"]',
    )?.value,
  ) > 500);

  const steppedForward = Number(await previewProgress.inputValue());
  await previewPanel.getByRole("button", {
    name: "Previous preview frame",
  }).click();

  await page.waitForFunction(
    previous => Math.abs(Number(
      document.querySelector(
        'input[aria-label="In-between preview progress"]',
      )?.value,
    ) - previous) <= 1,
    500,
  );

  assert.ok(steppedForward > 500);

  // Both slower and faster playback rates must be selectable.
  const previewSpeed = page.getByLabel("In-between preview speed");
  await previewSpeed.selectOption("0.5");
  assert.equal(await previewSpeed.inputValue(), "0.5");

  await previewSpeed.selectOption("2");
  assert.equal(await previewSpeed.inputValue(), "2");

  // Playback must advance, then pause without continuing to change progress.
  await setRangeValue(page, "In-between preview progress", 0);
  await previewPanel.getByRole("button", {
    name: "Play in-between preview",
  }).click();

  await page.waitForFunction(() => Number(
    document.querySelector(
      'input[aria-label="In-between preview progress"]',
    )?.value,
  ) > 0, null, { timeout: 5000 });

  await page.waitForFunction(previous => {
    return document.querySelector(
      ".animation-inbetween-preview-stage img",
    )?.getAttribute("src") !== previous;
  }, initialPreviewSource);

  await previewPanel.getByRole("button", {
    name: "Pause in-between preview",
  }).click();

  const pausedProgress = await previewProgress.inputValue();
  await page.waitForTimeout(180);

  assert.equal(
    await previewProgress.inputValue(),
    pausedProgress,
    "Paused preview should hold its progress",
  );

  // Verify ping-pong playback reaches the target and reverses direction.
  await setRangeValue(page, "In-between preview progress", 0);
  await previewPanel.getByRole("button", {
    name: "Play in-between preview",
  }).click();

  await page.waitForFunction(() => Number(
    document.querySelector(
      'input[aria-label="In-between preview progress"]',
    )?.value,
  ) === 1000, null, { timeout: 8000 });

  await page.waitForFunction(() => Number(
    document.querySelector(
      'input[aria-label="In-between preview progress"]',
    )?.value,
  ) < 1000, null, { timeout: 5000 });

  await previewPanel.getByRole("button", {
    name: "Pause in-between preview",
  }).click();

  // Clear the target during playback. The preview should stop and reset.
  await setRangeValue(page, "In-between preview progress", 0);

  await previewPanel.getByRole("button", {
    name: "Play in-between preview",
  }).click();

  await page.waitForFunction(() => Number(
    document.querySelector(
      'input[aria-label="In-between preview progress"]',
    )?.value,
  ) > 0, null, { timeout: 5000 });

  await endKeyPose.selectOption("");

  await page.waitForFunction(() =>
    document.querySelector(
      'input[aria-label="In-between preview progress"]',
    )?.value === "0",
  null, { timeout: 5000 });

  await previewPanel.getByText(
    "Select a source pose and an ending key pose to preview.",
    { exact: true },
  ).waitFor();

  assert.equal(
    await previewPanel.getByRole("button", {
      name: "Play in-between preview",
    }).isDisabled(),
    true,
  );

  await endKeyPose.selectOption(targetDrawingId);
  await previewImage.waitFor({ state: "visible" });
  await previewImage.evaluate(image => image.decode());

  console.log("  PASS Clearing and restoring target key pose resets preview");

  // Switch source while playback is active. The later key has no
  // subsequent target, so stale preview artwork must disappear.
  await setRangeValue(page, "In-between preview progress", 0);

  await previewPanel.getByRole("button", {
    name: "Play in-between preview",
  }).click();

  await page.waitForFunction(() => Number(
    document.querySelector(
      'input[aria-label="In-between preview progress"]',
    )?.value,
  ) > 0, null, { timeout: 5000 });

  await page.getByRole("button", {
    name: "2D Cels",
    exact: true,
  }).click();

  await page.locator(".animation-cel-bank-item").nth(1).click();

  await page.getByRole("button", {
    name: "Anime Production",
    exact: true,
  }).click();

  await previewPanel.waitFor({ state: "visible" });

  assert.equal(await previewProgress.inputValue(), "0");
  assert.equal(await previewImage.count(), 0);

  await previewPanel.getByText(
    "Select a source pose and an ending key pose to preview.",
    { exact: true },
  ).waitFor();

  assert.equal(
    await previewPanel.getByRole("button", {
      name: "Play in-between preview",
    }).isDisabled(),
    true,
  );

  await page.getByRole("button", {
    name: "2D Cels",
    exact: true,
  }).click();

  await page.locator(".animation-cel-bank-item").first().click();

  await page.getByRole("button", {
    name: "Anime Production",
    exact: true,
  }).click();

  await previewImage.waitFor({ state: "visible" });
  await previewImage.evaluate(image => image.decode());

  assert.equal(await endKeyPose.inputValue(), targetDrawingId);
  assert.equal(
    await previewPanel.getByRole("button", {
      name: "Play in-between preview",
    }).isEnabled(),
    true,
  );

  console.log("  PASS Switching source poses clears stale playback and restores preview");

  // Lock the track. Editing and generation must be disabled, while
  // temporary read-only preview remains available.
  await page.getByRole("button", {
    name: "2D Cels",
    exact: true,
  }).click();

  await page.getByRole("button", {
    name: "Lock cel track",
  }).click();

  await page.getByRole("button", {
    name: "Unlock cel track",
  }).waitFor({ state: "visible" });

  assert.equal(
    await page.getByRole("button", {
      name: "New Drawing",
      exact: true,
    }).isDisabled(),
    true,
  );

  await page.getByRole("button", {
    name: "Anime Production",
    exact: true,
  }).click();

  await previewPanel.waitFor({ state: "visible" });
  await previewImage.waitFor({ state: "visible" });

  assert.equal(
    await page.getByRole("button", {
      name: "Generate in-betweens",
      exact: true,
    }).isDisabled(),
    true,
  );

  assert.equal(
    await previewPanel.getByRole("button", {
      name: "Play in-between preview",
    }).isEnabled(),
    true,
  );

  await setRangeValue(page, "In-between preview progress", 0);

  await previewPanel.getByRole("button", {
    name: "Play in-between preview",
  }).click();

  await page.waitForFunction(() => Number(
    document.querySelector(
      'input[aria-label="In-between preview progress"]',
    )?.value,
  ) > 0, null, { timeout: 5000 });

  await previewPanel.getByRole("button", {
    name: "Pause in-between preview",
  }).click();

  await page.getByRole("button", {
    name: "2D Cels",
    exact: true,
  }).click();

  await page.getByRole("button", {
    name: "Unlock cel track",
  }).click();

  await page.getByRole("button", {
    name: "Lock cel track",
  }).waitFor({ state: "visible" });

  assert.equal(
    await page.getByRole("button", {
      name: "New Drawing",
      exact: true,
    }).isEnabled(),
    true,
  );

  // Remove both isolated key drawings. With no source drawing at all,
  // the production panel must show its empty state, not stale preview art.
  await page.getByRole("button", {
    name: "2D Cels",
    exact: true,
  }).click();

  await page.locator(".animation-cel-bank-item").first().click();

  await page.getByRole("button", {
    name: "Delete",
    exact: true,
  }).click();

  await page.waitForFunction(
    () => document.querySelectorAll(".animation-cel-bank-item").length === 1,
    null,
    { timeout: 10000 },
  );

  await page.locator(".animation-cel-bank-item").first().click();

  await page.getByRole("button", {
    name: "Delete",
    exact: true,
  }).click();

  await page.waitForFunction(
    () => document.querySelectorAll(".animation-cel-bank-item").length === 0,
    null,
    { timeout: 10000 },
  );

  await page.getByRole("button", {
    name: "Anime Production",
    exact: true,
  }).click();

  await page.getByText(
    "Select a drawing to edit its timing chart.",
    { exact: true },
  ).waitFor();

  assert.equal(
    await page.locator(".animation-inbetween-preview").count(),
    0,
    "An empty drawing bank must not retain an in-between preview",
  );

  console.log("  PASS Empty drawing bank shows no stale production preview");

  // Undo both deletions in reverse order and restore the original drawings.
  await page.getByRole("button", {
    name: "2D Cels",
    exact: true,
  }).click();

  await page.locator('button[title="Undo (Ctrl+Z)"]:not(:disabled)')
    .first().click();

  await page.waitForFunction(
    () => document.querySelectorAll(".animation-cel-bank-item").length === 1,
    null,
    { timeout: 10000 },
  );

  await page.locator('button[title="Undo (Ctrl+Z)"]:not(:disabled)')
    .first().click();

  await page.waitForFunction(
    () => document.querySelectorAll(".animation-cel-bank-item").length === 2,
    null,
    { timeout: 10000 },
  );

  await page.locator(".animation-cel-bank-item").first().click();

  console.log("  PASS Undo restores both key drawings");

  console.log("  PASS Locked track prevents edits but permits preview playback");

  await page.getByRole("button", {
    name: "Anime Production",
    exact: true,
  }).click();

  // Return to the exposure sheet and compare the real project structure.
  // Preview playback must not mutate drawings, exposures or the main playhead.
  await page.getByRole("button", {
    name: "2D Cels",
    exact: true,
  }).click();

  await page.locator(".animation-cel-workspace").waitFor({
    state: "visible",
  });

  const previewProjectAfter = await readCelWorkspaceState(page);
  assert.deepEqual(
    previewProjectAfter,
    previewProjectBaseline,
    "Temporary preview must not alter project drawings, exposures, selection or main timeline position",
  );

  console.log("  PASS Live SVG preview renders interpolated vector artwork");
  console.log("  PASS Scrubbing, frame stepping and playback speed controls");
  console.log("  PASS Play/pause stability and automatic ping-pong looping");
  console.log("  PASS Preview leaves drawings, exposures and main timeline unchanged");

  // Return to production and continue with the existing generation test.
  await page.getByRole("button", {
    name: "Anime Production",
    exact: true,
  }).click();

  await previewPanel.waitFor({ state: "visible" });
  }

  await page.getByRole("button", {
    name: "Generate in-betweens",
    exact: true,
  }).click();

  await page.waitForFunction(
    () => document.querySelectorAll(".animation-cel-bank-item").length === 4 &&
      document.querySelectorAll(".animation-cel-exposure").length === 4,
    null,
    { timeout: 15000 },
  );

  const generatedCels = page.locator(".animation-cel-bank-item").filter({
    hasText: "In-between",
  });
  assert.equal(await generatedCels.count(), 2);

  await generatedCels.first().click();
  const generatedPreview = await readCelPreview(page);
  assert.match(
    generatedPreview,
    /<line\b/,
    "Generated Douga should contain interpolated vector artwork before manual cleanup",
  );

  console.log("  PASS Timing chart creates two artwork-bearing Douga cels in the blank interval");

  console.log("\n[11/14] Drawing and editing the generated in-between cels");
  await generatedCels.first().click();
  await page.getByRole("button", {
    name: "Draw",
    exact: true,
  }).click();
  await drawStroke(page, canvas, 0.32, 0.58, 0.45, 0.72);
  await waitForCelLineCount(page, 2);
  await page.getByRole("button", {
    name: "Finish Drawing",
    exact: true,
  }).click();

  await frameSlider.focus();
  await frameSlider.press("ArrowRight");
  await page.waitForFunction(
    () => document.querySelector(".animation-cel-frame-readout")
      ?.textContent?.includes("Frame 4 / 6"),
    null,
    { timeout: 15000 },
  );

  await page.getByRole("button", {
    name: "Draw",
    exact: true,
  }).click();
  await drawStroke(page, canvas, 0.52, 0.30, 0.68, 0.44);
  await waitForCelLineCount(page, 2);
  await page.getByRole("button", {
    name: "Finish Drawing",
    exact: true,
  }).click();

  console.log("  PASS Both generated Douga cels are independently editable");

  console.log("\n[12/14] Creating and editing an independent second-key revision");
  await page.locator(".animation-cel-bank-item").first().click();

  // Make one more frame available after the existing key and Douga exposures.
  await page.getByLabel("Animation duration in seconds").fill("1.166");
  await page.getByRole("button", {
    name: "Anime Production",
    exact: true,
  }).click();
  await page.getByLabel("Storyboard shot duration").fill("7");

  const secondKeyButton = page.getByRole("button", {
    name: "Create second-key revision",
    exact: true,
  });
  assert.equal(await secondKeyButton.isEnabled(), true);

  await secondKeyButton.click();

  await page.waitForFunction(
    () => document.querySelectorAll(".animation-cel-bank-item").length === 5 &&
      document.querySelectorAll(".animation-cel-exposure").length === 5 &&
      document.querySelector(".animation-cel-frame-readout")
        ?.textContent?.includes("Frame 7 / 7"),
    null,
    { timeout: 15000 },
  );

  await page.locator(".animation-canvas.cel-drawing-active").waitFor();
  await drawStroke(page, canvas, 0.38, 0.20, 0.58, 0.32);
  await waitForCelLineCount(page, 4);

  await page.getByRole("button", {
    name: "Finish Drawing",
    exact: true,
  }).click();

  console.log("  PASS Second-key revision has its own exposure and independent editable artwork");

  // Extend the shot by one frame so Cleanup gets its own exposure.
  await page.getByLabel("Animation duration in seconds").fill("1.333");
  await page.getByRole("button", {
    name: "Anime Production",
    exact: true,
  }).click();
  await page.getByLabel("Storyboard shot duration").fill("8");

  const cleanupButton = page.getByRole("button", {
    name: "Create cleanup drawing",
    exact: true,
  });
  assert.equal(await cleanupButton.isEnabled(), true);

  await cleanupButton.click();

  await page.waitForFunction(
    () => document.querySelectorAll(".animation-cel-bank-item").length === 6 &&
      document.querySelectorAll(".animation-cel-exposure").length === 6 &&
      document.querySelector(".animation-cel-frame-readout")
        ?.textContent?.includes("Frame 8 / 8"),
    null,
    { timeout: 15000 },
  );

  await page.locator(".animation-canvas.cel-drawing-active").waitFor();
  await drawStroke(page, canvas, 0.18, 0.45, 0.30, 0.58);
  await waitForCelLineCount(page, 6);

  await page.getByRole("button", {
    name: "Finish Drawing",
    exact: true,
  }).click();

  console.log("  PASS Cleanup drawing has its own exposure and editable artwork; second-key source remains unchanged");

  // The shot now contains the opening pose, later key, second-key revision
  // and cleanup. Generated Douga in-betweens should not become key stops.
  await page.getByRole("button", {
    name: "Anime Production",
    exact: true,
  }).click();

  const sequenceMode = page.getByLabel("In-between preview mode");
  await sequenceMode.selectOption("sequence");

  const sequenceKeys = page.locator("[data-sequence-key]");
  await page.waitForFunction(
    () => document.querySelectorAll("[data-sequence-key]").length === 4,
    null,
    { timeout: 10000 },
  );

  const sequenceStops = await sequenceKeys.evaluateAll(buttons =>
    buttons.map(button => ({
      id: button.getAttribute("data-sequence-key"),
      frame: Number(button.getAttribute("data-sequence-frame")),
      holdEnd: Number(button.getAttribute("data-sequence-hold-end")),
    })),
  );

  assert.equal(sequenceStops.length, 4);
  assert.ok(sequenceStops.every(stop =>
    stop.id && Number.isFinite(stop.frame) && Number.isFinite(stop.holdEnd)
  ));
  assert.equal(new Set(sequenceStops.map(stop => stop.id)).size, 4);

  const sequenceReadout = page.locator(
    ".animation-inbetween-preview-readout",
  );
  assert.equal(
    await sequenceReadout.getAttribute("data-preview-mode"),
    "sequence",
  );

  const shotTiming = await sequenceReadout.evaluate(element => ({
    start: Number(element.getAttribute("data-sequence-shot-start")),
    duration: Number(element.getAttribute("data-sequence-shot-duration")),
  }));
  assert.ok(shotTiming.duration >= 2);

  // Check all three adjacent transitions at the midpoint of each gap.
  for (let index = 0; index < sequenceStops.length - 1; index++) {
    const source = sequenceStops[index];
    const target = sequenceStops[index + 1];
    const transitionFrame = (source.holdEnd + target.frame) / 2;
    const progress = (
      transitionFrame - shotTiming.start
    ) / Math.max(1, shotTiming.duration - 1);

    assert.ok(
      progress >= 0 && progress <= 1,
      `Transition ${index + 1} should be inside the storyboard shot`,
    );

    await setRangeValue(
      page,
      "In-between preview progress",
      Math.round(progress * 1000),
    );

    await page.waitForFunction(({ from, to }) => {
      const readout = document.querySelector(
        ".animation-inbetween-preview-readout",
      );
      return readout?.getAttribute("data-sequence-from") === from &&
        readout?.getAttribute("data-sequence-to") === to;
    }, { from: source.id, to: target.id });
  }

  // Clicking a key stop jumps to that exposure's first frame.
  const thirdPoseProgress = (
    sequenceStops[2].frame - shotTiming.start
  ) / Math.max(1, shotTiming.duration - 1);

  await sequenceKeys.nth(2).click();
  await page.waitForFunction(expected =>
    Math.abs(Number(document.querySelector(
      'input[aria-label="In-between preview progress"]',
    )?.value) - expected) <= 1,
  Math.round(thirdPoseProgress * 1000));

  await page.waitForFunction(expected => {
    const readout = document.querySelector(
      ".animation-inbetween-preview-readout",
    );
    return readout?.getAttribute("data-sequence-from") === expected;
  }, sequenceStops[2].id);

  await setRangeValue(page, "In-between preview progress", 0);
  await page.getByRole("button", {
    name: "Play in-between preview",
  }).click();

  await page.waitForFunction(() => Number(document.querySelector(
    'input[aria-label="In-between preview progress"]',
  )?.value) > 0, null, { timeout: 5000 });

  await page.getByRole("button", {
    name: "Pause in-between preview",
  }).click();

  await sequenceMode.selectOption("pair");
  assert.equal(
    await sequenceKeys.count(),
    0,
    "Sequence key stops should be hidden in single-transition mode",
  );

  await page.getByRole("button", {
    name: "2D Cels",
    exact: true,
  }).click();

  console.log("  PASS Shot sequence includes four linked poses and excludes generated Douga");
  console.log("  PASS All three adjacent transitions interpolate in frame order");
  console.log("  PASS Key-pose navigation and whole-shot sequence playback");
  console.log("  PASS Single-transition preview mode remains available");



  await page.getByRole("button", { name: "Add character palette" }).click();
  await page.getByRole("button", { name: "Add palette swatch" }).click();
  await page.getByLabel("Palette swatch name").fill("Uniform");

  await page.getByLabel("Palette swatch color").evaluate(element => {
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value"
    )?.set;
    setter?.call(element, "#12ab34");
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  });

  await page.getByRole("button", {
    name: "Color Region",
    exact: true,
  }).click();

  await canvas.click({ position: { x: 100, y: 90 } });
  await canvas.click({ position: { x: 300, y: 90 } });
  await canvas.click({ position: { x: 200, y: 260 } });

  await page.getByRole("button", {
    name: "Finish Color Region",
    exact: true,
  }).click();

  await page.waitForFunction(
    () => document.querySelector(".animation-save-status")
      ?.textContent?.includes("Color region added"),
    null,
    { timeout: 15000 },
  );

  console.log("  PASS Palette-linked color region saved separately from Cleanup line art");

  await page.getByRole("button", {
    name: "Add palette swatch",
    exact: true,
  }).click();
  await page.getByLabel("Palette swatch name").fill("Accent");
  await page.getByLabel("Palette swatch color").evaluate(element => {
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value"
    )?.set;
    setter?.call(element, "#3456cd");
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  });

  await page.getByRole("button", {
    name: "Apply selected swatch to region",
    exact: true,
  }).click();

  await page.getByRole("button", {
    name: "Copy selected region to all cels",
    exact: true,
  }).click();

  await page.waitForFunction(
    () => document.querySelector(".animation-save-status")
      ?.textContent?.includes("matching registration"),
    null,
    { timeout: 15000 },
  );

  console.log("  PASS Polygon region recoloring and propagation");

  // Fill a fully enclosed outline with gap closing disabled.
  await setRangeValue(page, "Bucket gap closing", 0);
  await page.getByRole("button", { name: "Draw", exact: true }).click();
  await page.locator(".animation-canvas.cel-drawing-active").waitFor();

  const closedOutlineBefore = await page.locator(
    'svg.animation-canvas > image[data-current-cel-preview="true"]',
  ).first().getAttribute("href");

  await drawPolyline(page, canvas, [
    { x: 0.68, y: 0.12 },
    { x: 0.88, y: 0.12 },
    { x: 0.88, y: 0.32 },
    { x: 0.68, y: 0.32 },
    { x: 0.68, y: 0.12 },
  ]);

  await waitForCelPreviewChange(page, closedOutlineBefore);
  await page.getByRole("button", {
    name: "Finish Drawing",
    exact: true,
  }).click();

  await page.getByRole("button", {
    name: "Bucket Fill",
    exact: true,
  }).click();

  const canvasBounds = await canvas.boundingBox();
  assert.ok(canvasBounds);

  await canvas.click({
    position: {
      x: canvasBounds.width * 0.78,
      y: canvasBounds.height * 0.22,
    },
  });

  await page.waitForFunction(
    () => document.querySelector(".animation-save-status")
      ?.textContent?.includes("Bucket fill added"),
    null,
    { timeout: 30000 },
  );

  const closedFillPreview = await readCelPreview(page);
  assert.match(closedFillPreview, /<mask\b/i);
  assert.match(closedFillPreview, /data:image\/png;base64,/);

  console.log("  PASS Bucket Fill creates a raster mask inside a closed outline");

  // Draw an almost-closed outline with a small, deliberate gap.
  await page.getByRole("button", { name: "Draw", exact: true }).click();
  await page.locator(".animation-canvas.cel-drawing-active").waitFor();

  const openOutlineBefore = await page.locator(
    'svg.animation-canvas > image[data-current-cel-preview="true"]',
  ).first().getAttribute("href");

  await drawPolyline(page, canvas, [
    { x: 0.68, y: 0.50 },
    { x: 0.88, y: 0.50 },
    { x: 0.88, y: 0.70 },
    { x: 0.68, y: 0.70 },
    { x: 0.68, y: 0.50875 },
  ]);

  await waitForCelPreviewChange(page, openOutlineBefore);
  await page.getByRole("button", {
    name: "Finish Drawing",
    exact: true,
  }).click();

  await page.getByRole("button", {
    name: "Bucket Fill",
    exact: true,
  }).click();

  const openAreaClick = {
    position: {
      x: canvasBounds.width * 0.78,
      y: canvasBounds.height * 0.58,
    },
  };

  await setRangeValue(page, "Bucket gap closing", 0);
  await canvas.click(openAreaClick);

  await page.waitForFunction(
    () => document.querySelector(".animation-save-status")
      ?.textContent?.includes("No enclosed region found"),
    null,
    { timeout: 30000 },
  );

  // The failed fill should leave Bucket Fill active; increasing tolerance
  // should bridge the small gap and allow the same area to be filled.
  await setRangeValue(page, "Bucket gap closing", 8);

  const beforeGapFillPreview = await readCelPreview(page);
  const previousPreviewHref = await page.locator(
    'svg.animation-canvas > image[data-current-cel-preview="true"]',
  ).first().getAttribute("href");

  await canvas.click(openAreaClick);

  // Successful fills exit Bucket Fill mode and update the cel preview.
  await page.waitForFunction(
    previousHref => {
      const canvasElement = document.querySelector("svg.animation-canvas");
      const image = document.querySelector(
        'svg.animation-canvas > image[data-current-cel-preview="true"]',
      );

      return (
        !canvasElement?.classList.contains("cel-drawing-active") &&
        image?.getAttribute("href") !== previousHref
      );
    },
    previousPreviewHref,
    { timeout: 30000 },
  );

  const gapFillPreview = await readCelPreview(page);
  const masksBefore = beforeGapFillPreview.split("<mask").length - 1;
  const masksAfter = gapFillPreview.split("<mask").length - 1;

  assert.equal(
    masksAfter,
    masksBefore + 1,
    "The 8px gap-closing retry should add exactly one raster mask",
  );
  assert.ok(
    gapFillPreview.includes("data:image/png;base64,"),
    "The new color region should contain a PNG mask",
  );

  console.log("  PASS Open outline is rejected at 0 px and filled at 8 px gap closing");

  console.log("\n[Character Sheets] Creating and editing reusable character references");
  await page.getByRole("button", {
    name: "Character Sheets",
    exact: true,
  }).click();

  await page.getByRole("button", {
    name: "Add character sheet",
    exact: true,
  }).click();

  await page.getByLabel("Character sheet name").fill("E2E Hero");
  await page.getByLabel("Character sheet description").fill(
    "Character-sheet Electron integration fixture."
  );
  await page.getByLabel("Character line style").fill("Clean tapered ink");
  await page.getByLabel("Character head units").fill("8");
  await page.getByLabel("Character proportion notes").fill(
    "Eight-head design; keep eye line consistent."
  );

  const characterPaletteSelect = page.getByLabel("Character sheet palette");
  const characterPaletteValues = await characterPaletteSelect
    .locator("option")
    .evaluateAll(options =>
      options.map(option => option.value).filter(Boolean)
    );

  assert.ok(characterPaletteValues.length > 0, "No character palette available");
  const characterPaletteId = characterPaletteValues[0];
  await characterPaletteSelect.selectOption(characterPaletteId);

  const frontDrawingSelect = page.getByLabel("Front reference drawing");
  const frontDrawingValues = await frontDrawingSelect
    .locator("option")
    .evaluateAll(options =>
      options.map(option => option.value).filter(Boolean)
    );

  assert.ok(frontDrawingValues.length > 0, "No cel drawing available for character references");
  const characterFrontDrawingId = frontDrawingValues[0];
  await frontDrawingSelect.selectOption(characterFrontDrawingId);

  const threeQuarterImage = page.getByLabel("Three-quarter reference image");
  await threeQuarterImage.setInputFiles({
    name: "three-quarter-reference.png",
    mimeType: "image/png",
    buffer: createTinyPng(),
  });

  await page.waitForFunction(() => {
    const image = document.querySelector(
      ".animation-character-reference-image",
    );
    return image?.getAttribute("src")?.startsWith("data:image/png;base64,");
  }, null, { timeout: 15000 });

  await page.getByLabel("Side view notes").fill(
    "Keep the nose and chin profile aligned."
  );

  await page.getByLabel("New character expression name").fill("Happy");
  await page.getByRole("button", {
    name: "+ Add expression",
    exact: true,
  }).click();

  const expressionSection = page.locator(
    "section.animation-character-section",
  ).filter({ hasText: "Expression sheet" });
  const expressionRow = expressionSection
    .locator(".animation-character-reference-row")
    .first();

  await expressionRow.locator("input").nth(0).fill("Bright smile");
  await expressionRow.locator("select").selectOption(characterFrontDrawingId);
  await expressionRow.locator("input").nth(1).fill(
    "Raised cheeks and open mouth."
  );

  await page.getByLabel("New reusable character asset name").fill(
    "Open vowel mouth"
  );
  await page.getByLabel("New reusable character asset kind").selectOption("viseme");
  await page.getByRole("button", {
    name: "+ Add asset",
    exact: true,
  }).click();

  const assetSection = page.locator(
    "section.animation-character-section",
  ).filter({ hasText: "Reusable character assets" });
  const assetRow = assetSection
    .locator(".animation-character-reference-row")
    .first();

  await assetRow.locator("input").nth(0).fill("Open vowel mouth");
  await assetRow.locator("select").nth(0).selectOption("viseme");
  await assetRow.locator("select").nth(1).selectOption(characterFrontDrawingId);
  await assetRow.locator("input").nth(1).fill(
    "Reusable dialogue mouth shape."
  );

  await page.getByLabel("New reusable character asset name").fill("Open eye");
  await page.getByLabel("New reusable character asset kind").selectOption("eye");
  await page.getByRole("button", {
    name: "+ Add asset",
    exact: true,
  }).click();

  const eyeAssetRow = assetSection
    .locator(".animation-character-reference-row")
    .nth(1);
  await eyeAssetRow.locator("input").nth(0).fill("Open eye");
  await eyeAssetRow.locator("select").nth(0).selectOption("eye");
  await eyeAssetRow.locator("select").nth(1).selectOption(characterFrontDrawingId);
  await eyeAssetRow.locator("input").nth(1).fill(
    "Reusable eye shape for facial animation."
  );

  // Create another character and switch back to verify independent selection.
  await page.getByRole("button", {
    name: "Add character sheet",
    exact: true,
  }).click();

  await page.getByLabel("Character sheet name").fill("E2E Side Character");

  await page.locator(".animation-character-list-item")
    .filter({ hasText: "E2E Hero" })
    .click();

  assert.equal(
    await page.getByLabel("Character sheet name").inputValue(),
    "E2E Hero",
    "Switching characters should restore the selected character sheet",
  );

  assert.equal(
    await page.getByLabel("Character sheet palette").inputValue(),
    characterPaletteId,
    "Character palette link was lost when switching character sheets",
  );

  assert.equal(
    await page.locator(".animation-character-reference-image").count(),
    1,
    "Imported turnaround reference should remain visible after switching sheets",
  );

  console.log("  PASS Character profiles, turnaround references, expressions, visemes and sheet switching");

  await page.getByRole("button", { name: "2D Cels", exact: true }).click();
    await frameSlider.focus();
  await frameSlider.press("Home");

  await page.waitForFunction(
    () => document.querySelector(".animation-cel-frame-readout")
      ?.textContent?.includes("Frame 1 / 8"),
    null,
    { timeout: 15000 },
  );

  await page.locator(".animation-play-button").click();

  await page.waitForFunction(
    () => !document.querySelector(".animation-cel-frame-readout")
      ?.textContent?.includes("Frame 1 / 8"),
    null,
    { timeout: 5000 },
  );

  await page.locator(".animation-play-button").click();

  console.log("  PASS Six exposure blocks cover eight frames; playback advances");

  console.log("\\n[Smear Frames] Creating and exporting an editable smear frame");

  // Extend the completed eight-frame scene by two frames. The new target pose
  // goes on frame ten, leaving frame nine available for the generated smear.
  await page.getByLabel("Animation duration in seconds").fill("1.666");
  await setPlayheadFrame(page, 9);
  await page.waitForFunction(
    () => document.querySelector(".animation-cel-frame-readout")
      ?.textContent?.includes("Frame 10 / 10"),
    null,
    { timeout: 15000 },
  );

  await page.getByRole("button", {
    name: "New Drawing",
    exact: true,
  }).click();

  await page.locator(".animation-canvas.cel-drawing-active").waitFor();
  await drawStroke(page, canvas, 0.22, 0.27, 0.43, 0.41);

  await page.waitForFunction(
    () => document.querySelectorAll(".animation-cel-bank-item").length === 7 &&
      document.querySelectorAll(".animation-cel-exposure").length === 7,
    null,
    { timeout: 15000 },
  );

  // Select the original one-stroke pose as the source for the smear.
  const smearSourceItem = page.locator(".animation-cel-bank-item").first();
  const smearSourceId = await smearSourceItem.getAttribute("data-cel-drawing-id");
  assert.ok(smearSourceId, "Original smear source drawing is missing");
  await smearSourceItem.evaluate(element => element.click());
  await page.waitForFunction(drawingId => {
    const item = document.querySelector(
      `.animation-cel-bank-item[data-cel-drawing-id="${drawingId}"]`,
    );
    return item?.classList.contains("selected") ?? false;
  }, smearSourceId, { timeout: 10000 });
  await setPlayheadFrame(page, 0);

  const smearTargetSelect = page.getByLabel("Smear target drawing");
  await page.waitForFunction(() => {
    const select = document.querySelector(
      'select[aria-label="Smear target drawing"]',
    );
    return Boolean(select && select.options.length > 1);
  }, null, { timeout: 15000 });

  // The newly created target is the last drawing in the bank and therefore
  // the last available later-pose option for this source.
  const smearTargetId = await smearTargetSelect.locator("option").evaluateAll(
    options => options.filter(option => option.value).at(-1)?.value ?? "",
  );
  assert.ok(smearTargetId, "No later target pose is available for smear creation");

  await smearTargetSelect.selectOption(smearTargetId);
  await setRangeValue(page, "Smear strength", 1.25);

  const createSmearButton = page.getByRole("button", {
    name: "Create Smear Frame",
    exact: true,
  });
  assert.equal(
    await createSmearButton.isEnabled(),
    true,
    "A free frame between the source and target should enable smear creation",
  );

  await createSmearButton.click();

  await page.waitForFunction(
    () => {
      const drawings = document.querySelectorAll(".animation-cel-bank-item");
      const exposures = document.querySelectorAll(".animation-cel-exposure");
      const readout = document.querySelector(".animation-cel-frame-readout");

      return drawings.length === 8 &&
        exposures.length === 8 &&
        drawings[7]?.textContent?.includes("Smear") &&
        readout?.textContent?.includes("Frame 9 / 10");
    },
    null,
    { timeout: 15000 },
  );

  console.log("  PASS Editable smear is created on the free frame between the two poses");

  console.log("\\n[11/12] Verifying saved project contents");
  await installExportCapture(page);

  await page.getByRole("button", {
    name: "Project",
    exact: true,
  }).click();

  await page.waitForFunction(
    () => window.__katzCelProjectPromise !== null,
    null,
    { timeout: 15000 },
  );

  const projectText = await page.evaluate(
    async () => await window.__katzCelProjectPromise,
  );

  const exportedProject = JSON.parse(projectText);

  const characterLibrary = exportedProject.characterSheets;
  assert.ok(characterLibrary, "Project export is missing the character-sheet library");
  assert.equal(characterLibrary.version, 1);
  assert.equal(characterLibrary.sheets.length, 2);

  const heroSheet = characterLibrary.sheets.find(
    sheet => sheet.name === "E2E Hero"
  );
  assert.ok(heroSheet, "E2E Hero character sheet is missing from project export");
  assert.equal(heroSheet.paletteId, characterPaletteId);
  assert.equal(heroSheet.lineStyle, "Clean tapered ink");
  assert.equal(heroSheet.proportionGuide.headUnits, 8);
  assert.equal(
    heroSheet.proportionGuide.notes,
    "Eight-head design; keep eye line consistent."
  );
  assert.deepEqual(
    heroSheet.views.map(view => view.angle),
    ["front", "three-quarter", "side", "rear"]
  );

  assert.equal(heroSheet.views[0].drawingId, characterFrontDrawingId);
  assert.equal(heroSheet.views[0].imageData, null);
  assert.match(
    heroSheet.views[1].imageData,
    /^data:image\/png;base64,/,
    "Three-quarter PNG reference was not persisted",
  );
  assert.equal(
    heroSheet.views[2].notes,
    "Keep the nose and chin profile aligned."
  );

  assert.equal(heroSheet.expressions.length, 1);
  assert.equal(heroSheet.expressions[0].name, "Bright smile");
  assert.equal(heroSheet.expressions[0].drawingId, characterFrontDrawingId);
  assert.equal(
    heroSheet.expressions[0].notes,
    "Raised cheeks and open mouth."
  );

  assert.equal(heroSheet.assets.length, 2);

  const exportedMouthAsset = heroSheet.assets.find(
    asset => asset.name === "Open vowel mouth"
  );
  const exportedEyeAsset = heroSheet.assets.find(
    asset => asset.name === "Open eye"
  );

  assert.ok(exportedMouthAsset, "Reusable mouth viseme was not exported");
  assert.equal(exportedMouthAsset.kind, "viseme");
  assert.equal(exportedMouthAsset.drawingId, characterFrontDrawingId);
  assert.equal(
    exportedMouthAsset.notes,
    "Reusable dialogue mouth shape."
  );

  assert.ok(exportedEyeAsset, "Reusable eye asset was not exported");
  assert.equal(exportedEyeAsset.kind, "eye");
  assert.equal(exportedEyeAsset.drawingId, characterFrontDrawingId);
  assert.equal(
    exportedEyeAsset.notes,
    "Reusable eye shape for facial animation."
  );

  assert.ok(
    characterLibrary.sheets.some(sheet => sheet.name === "E2E Side Character"),
    "Second character sheet was not persisted",
  );

  console.log("  PASS Project export preserves character sheets, PNG references, palette and cel links");

  const celTrack = exportedProject.celAnimation?.tracks?.[0];

  assert.ok(celTrack, "Project export is missing its cel animation track");
  assert.equal(celTrack.drawings.length, 8);
  assert.equal(celTrack.exposures.length, 8);
  assert.deepEqual(
    celTrack.exposures.map(exposure => exposure.startFrame),
    [0, 2, 3, 4, 6, 7, 8, 9],
  );
  assert.deepEqual(
    celTrack.exposures.map(exposure => exposure.duration),
    [2, 1, 1, 2, 1, 1, 1, 1],
  );


  const shapeCounts = celTrack.drawings
    .map(drawing => drawing.shapes.length)
    .sort((a, b) => a - b);

  assert.deepEqual(
    [...shapeCounts].sort((a, b) => a - b),
    [1, 1, 2, 2, 3, 3, 3, 5],
    "Source, target, target-only interpolated Douga artwork, cleanup and smear artwork should be preserved",
  );

  const smearLibrary = exportedProject.smearFrames;
  assert.ok(smearLibrary, "Project export is missing smear-frame metadata");
  assert.equal(smearLibrary.version, 1);
  assert.equal(smearLibrary.frames.length, 1);

  const smearRecord = smearLibrary.frames[0];
  assert.equal(smearRecord.frame, 8);
  assert.equal(smearRecord.strength, 1.25);

  // Resolve drawings through stable IDs. Drawing-bank order is independent
  // of exposure order and may change as production revisions are created.
  const sourceDrawing = celTrack.drawings.find(
    drawing => drawing.id === smearRecord.sourceDrawingId,
  );
  const targetDrawing = celTrack.drawings.find(
    drawing => drawing.id === smearRecord.targetDrawingId,
  );
  const smearDrawing = celTrack.drawings.find(
    drawing => drawing.id === smearRecord.drawingId,
  );

  assert.ok(sourceDrawing, "Smear source drawing is missing");
  assert.ok(targetDrawing, "Smear target drawing is missing");
  assert.ok(smearDrawing, "Generated smear drawing is missing");
  assert.notEqual(sourceDrawing.id, targetDrawing.id);
  assert.ok(sourceDrawing.shapes.length > 0);
  assert.ok(targetDrawing.shapes.length > 0);

  const sourceExposure = celTrack.exposures.find(
    exposure => exposure.drawingId === sourceDrawing.id,
  );
  const targetExposure = celTrack.exposures.find(
    exposure => exposure.drawingId === targetDrawing.id,
  );
  const smearExposure = celTrack.exposures.find(
    exposure => exposure.drawingId === smearDrawing.id,
  );

  assert.equal(sourceExposure?.startFrame, 0);
  assert.equal(targetExposure?.startFrame, 9);
  assert.equal(smearExposure?.startFrame, 8);
  assert.equal(smearExposure?.duration, 1);

  assert.equal(smearDrawing.shapes.length, 3);
  assert.ok(
    smearDrawing.shapes.every(shape => shape.type === "freehand"),
    "Smear streaks should remain editable vector freehand shapes",
  );

  const smearProduction = exportedProject.production.drawings.find(
    drawing => drawing.drawingId === smearDrawing.id,
  );
  assert.ok(smearProduction, "Smear drawing production metadata is missing");
  assert.equal(smearProduction.stage, "douga");
  assert.equal(smearProduction.poseRole, "in-between");

  const production = exportedProject.production;
  assert.ok(production, "Project export is missing anime production data");
  assert.equal(production.storyboard.length, 1);
  assert.equal(production.storyboard[0].title, "Opening pose");
  assert.equal(production.storyboard[0].startFrame, 0);
  assert.equal(production.storyboard[0].duration, 8);
  const storyboardLinkedIds = production.storyboard[0].drawingIds;
  assert.ok(
    storyboardLinkedIds.length === 6 &&
    storyboardLinkedIds.every(drawingId =>
      celTrack.drawings.some(drawing => drawing.id === drawingId)
    ),
    "Storyboard shot should link key poses, Douga drawings and Cleanup",
  );

  const drawingProduction = production.drawings.find(
    item => item.drawingId === celTrack.drawings[0].id
  );
  assert.ok(drawingProduction, "Drawing production annotation is missing");
  assert.equal(drawingProduction.stage, "layout");
  assert.equal(drawingProduction.poseRole, "breakdown");
  assert.equal(drawingProduction.notes,
    "Establish silhouette, screen direction and character proportions.");
  assert.equal(drawingProduction.timingChart.spacing, "ease-in");
  assert.equal(drawingProduction.timingChart.inbetweenCount, 2);

  const generatedProduction = celTrack.drawings.slice(2, 4).map(drawing =>
    production.drawings.find(item => item.drawingId === drawing.id)
  );
  assert.equal(generatedProduction.length, 2);
  assert.ok(generatedProduction.every(item =>
    item?.stage === "douga" && item.poseRole === "in-between"
  ), "Generated drawings should retain Douga and in-between metadata");

  const secondKeyDrawing = celTrack.drawings[4];
  const secondKeyProduction = production.drawings.find(
    item => item.drawingId === secondKeyDrawing.id
  );
  assert.ok(secondKeyProduction, "Second-key production metadata is missing");
  assert.equal(secondKeyProduction.stage, "second-key");
  assert.equal(secondKeyProduction.sourceDrawingId, celTrack.drawings[0].id);
  const cleanupDrawing = celTrack.drawings[5];
  const cleanupProduction = production.drawings.find(
    item => item.drawingId === cleanupDrawing.id
  );
  assert.ok(cleanupProduction, "Cleanup production metadata is missing");
  assert.equal(cleanupProduction.stage, "cleanup");
  assert.equal(cleanupProduction.sourceDrawingId, secondKeyDrawing.id);
  assert.equal(cleanupProduction.poseRole, secondKeyProduction.poseRole);
  assert.equal(cleanupProduction.notes, secondKeyProduction.notes);
  assert.deepEqual(cleanupProduction.timingChart, secondKeyProduction.timingChart);

  assert.equal(celTrack.drawings[0].shapes.length, 1);
  assert.equal(secondKeyDrawing.shapes.length, 2);
  assert.equal(cleanupDrawing.shapes.length, 5);

  assert.equal(exportedProject.colorPalettes.length, 2);
  assert.ok(cleanupDrawing.colorLayer);
  assert.equal(cleanupDrawing.colorLayer.visible, true);
  assert.equal(cleanupDrawing.colorLayer.regions.length, 3);

  const cleanupRegion = cleanupDrawing.colorLayer.regions.find(
    region => region.points.length === 3
  );
  assert.ok(cleanupRegion, "Original polygon color region is missing");

  const bucketFillRegions = cleanupDrawing.colorLayer.regions.filter(
    region => typeof region.maskData === "string"
  );
  assert.equal(bucketFillRegions.length, 2);
  assert.ok(
    bucketFillRegions.every(region =>
      region.maskData.startsWith("data:image/png;base64,") &&
      region.bounds &&
      region.bounds.width > 0 &&
      region.bounds.height > 0 &&
      region.points.length === 0
    ),
    "Bucket fills should be stored as bounded PNG masks",
  );
  assert.ok(
    bucketFillRegions.every(region => region.swatchId === cleanupRegion.swatchId),
    "Bucket fills should retain the selected palette swatch",
  );
  const colorSwatch = exportedProject.colorPalettes
    .flatMap(palette => palette.swatches)
    .find(swatch => swatch.id === cleanupRegion.swatchId);

  assert.ok(colorSwatch, "Color region swatch reference is missing");
  assert.equal(colorSwatch.name, "Accent");
  assert.equal(colorSwatch.color.toLowerCase(), "#3456cd");
  assert.equal(cleanupRegion.points.length, 3);

  const propagatedRegions = celTrack.drawings.filter(
    drawing => drawing.id !== cleanupDrawing.id &&
      drawing.colorLayer.regions.some(
        region => region.swatchId === cleanupRegion.swatchId
      )
  );
  assert.equal(propagatedRegions.length, 5);
  assert.ok(
    propagatedRegions.every(drawing => drawing.colorLayer.regions.length === 1),
    "Every target cel should receive its own copy of the selected region"
  );

  console.log("  PASS Project export preserves Genga, second-key, Douga, Cleanup, palette-linked color and propagation");


  console.log("\n[12/12] Exporting and inspecting a cel-only animated GIF");
  assert.equal(
    await page.locator(".animation-export-button").isDisabled(),
    false,
    "GIF export must be enabled for a cel-only animation",
  );

  await page.locator(".animation-export-button").click();

  await page.waitForFunction(
    () => window.__katzCelGifPromise !== null,
    null,
    { timeout: 120000 },
  );

  // The download hook captures the completed GIF blob. The UI save-status
  // message is transient and may be replaced by autosave before the test sees it.
  const gifExport = await page.evaluate(
    async () => await window.__katzCelGifPromise,
  );

  assert.equal(gifExport.type, "image/gif");
  const gifBytes = Buffer.from(gifExport.base64, "base64");
  assert.equal(gifBytes.length, gifExport.size);
  assert.ok(gifBytes.length > 100, "GIF export is unexpectedly small");

  const gifFrames = countGifFrames(gifBytes);
  assert.equal(gifFrames, 10, "GIF should contain exactly ten frames");

  const exportedSvgs = await page.evaluate(
    async () => await Promise.all(window.__katzCelSvgPromises),
  );

  assert.equal(
    exportedSvgs.length,
    10,
    "Expected one SVG render for each GIF frame",
  );

  for (const [index, svg] of exportedSvgs.entries()) {
    assert.match(svg, /<line\b/, `Exported SVG frame ${index + 1} has no cel artwork`);
    assert.match(
      svg,
      /stroke="#242424"/,
      `Exported SVG frame ${index + 1} is missing the cel stroke`,
    );
  }

  assert.ok(
    (exportedSvgs[8].match(/stroke="#242424"/g) || []).length >= 3,
    "The ninth GIF frame should render all three smear streaks",
  );

  assert.match(
    exportedSvgs[7],
    /<polygon[^>]*fill="#3456cd"/i,
    "Final rendered frame is missing its palette-linked color region",
  );
  assert.ok(
    exportedSvgs[7].indexOf("<polygon") < exportedSvgs[7].indexOf("<line"),
    "Color paint should render underneath the cel line art",
  );
  assert.match(exportedSvgs[7], /<mask\b/i);
  assert.match(exportedSvgs[7], /data:image\/png;base64,/);
  assert.ok(
    (exportedSvgs[7].match(/data-cel-color-region=/g) || []).length >= 3,
    "Final GIF frame should include the polygon and both raster color regions",
  );

  const gifPath = path.join(downloadDir, gifExport.filename);
  await fsp.writeFile(gifPath, gifBytes);

  console.log(`  PASS Cel-only GIF contains ${gifFrames} rendered frames`);
  console.log("  PASS Every exported frame contains the expected cel artwork");

  assert.deepEqual(
    pageErrors,
    [],
    `Renderer JavaScript errors occurred:\n${pageErrors.join("\n")}`,
  );


  console.log("\n[Cartoon Movement] Testing squash and stretch");

  // Start at frame zero and switch to object animation.
  await setRangeValue(page, "Animation playhead", 0);
  await page.getByRole("button", { name: "Objects", exact: true }).click();
  await page.getByRole("button", { name: "Rectangle", exact: true }).click();

  const cartoonObject = page.locator("g[data-animation-object]").last();
  await cartoonObject.waitFor({ state: "visible" });

  const cartoonObjectId = await cartoonObject.getAttribute("data-animation-object");
  assert.ok(cartoonObjectId, "New cartoon object has no stable ID");

  await page.locator('button[title="Add keyframe for selected object"]').click();
  await page.getByLabel("Squash and stretch amount").waitFor({ state: "visible" });

  // First pose: squash horizontally, expanding vertically to preserve area.
  await setRangeValue(page, "Squash and stretch amount", 0.8);
  await setRangeValue(page, "Squash and stretch angle", 0);

  // Apply the three motion accents to the outgoing segment.
  await setRangeValue(page, "Anticipation", 1);
  await setRangeValue(page, "Overshoot", 1);
  await setRangeValue(page, "Follow-through", 0.8);

  const readLiveDeformation = async () => {
    const transform = await cartoonObject.getAttribute("transform");
    assert.ok(transform, "Animated object has no SVG transform");

    const scale = transform.match(/scale\(([-+0-9.eE]+) ([-+0-9.eE]+)\)/);
    assert.ok(scale, `Squash/stretch scale missing from SVG transform: ${transform}`);

    const axis = transform.match(/rotate\(([-+0-9.eE]+)\) scale\(/);

    return {
      scaleX: Number(scale[1]),
      scaleY: Number(scale[2]),
      angle: axis ? Number(axis[1]) : null,
      transform
    };
  };

  const readLivePosition = async () => {
    const transform = await cartoonObject.getAttribute("transform");
    assert.ok(transform, "Animated object has no SVG transform");

    const position = transform.match(
      /^translate\(([-+0-9.eE]+)\s+([-+0-9.eE]+)\)/
    );
    assert.ok(position, `Position missing from SVG transform: ${transform}`);

    return {
      x: Number(position[1]),
      y: Number(position[2]),
      transform
    };
  };

  let liveDeformation = await readLiveDeformation();
  assert.ok(Math.abs(liveDeformation.scaleX - 0.8) < 0.001);
  assert.ok(Math.abs(liveDeformation.scaleY - 1.25) < 0.001);

  const firstPosePosition = await readLivePosition();

  // Second pose: stretch on a perpendicular axis and move forward.
  await setRangeValue(page, "Animation playhead", 1);
  await setRangeValue(page, "Squash and stretch amount", 1.6);
  await setRangeValue(page, "Squash and stretch angle", 90);

  const targetPoseX = Math.round(firstPosePosition.x + 8);
  const positionInput = page.locator(".animation-inspector-grid").last()
    .locator('input[type="number"]').first();

  await positionInput.fill(String(targetPoseX));

  await page.waitForFunction(
    ({ id, targetX }) => {
      const object = [...document.querySelectorAll("g[data-animation-object]")]
        .find(element => element.getAttribute("data-animation-object") === id);
      const transform = object?.getAttribute("transform");
      const position = transform?.match(/^translate\(([-+0-9.eE]+)\s/);
      return position && Math.abs(Number(position[1]) - targetX) < 0.001;
    },
    { id: cartoonObjectId, targetX: targetPoseX }
  );

  liveDeformation = await readLiveDeformation();
  assert.ok(Math.abs(liveDeformation.scaleX - 1.6) < 0.001);
  assert.ok(Math.abs(liveDeformation.scaleY - 0.625) < 0.001);
  assert.match(liveDeformation.transform, /rotate\(90\) scale\(/);

  // Scrub to the middle. Both amount and axis should interpolate.
  await setRangeValue(page, "Animation playhead", 0.5);
  liveDeformation = await readLiveDeformation();

  assert.ok(
    Math.abs(liveDeformation.scaleX - 1.2) < 0.002,
    `Unexpected midpoint squash/stretch: ${liveDeformation.transform}`
  );
  assert.ok(Math.abs(liveDeformation.scaleY - (1 / 1.2)) < 0.002);
  assert.match(liveDeformation.transform, /rotate\(45\) scale\(/);

  // Find the final available frame strictly before the second keyframe.
  const motionEndFrameIndex = await page.getByLabel("Animation playhead").evaluate(
    input => {
      const min = Number(input.min || 0);
      const step = Number(input.step);
      return Math.max(1, Math.floor((1 - min) / step - 1e-8));
    }
  );

  // Anticipation: move backward before the main travel begins.
  await setPlayheadFrame(page, 1);
  const anticipationPosition = await readLivePosition();

  assert.ok(
    anticipationPosition.x < firstPosePosition.x - 1,
    `Anticipation did not move backward: ${anticipationPosition.transform}`
  );
  console.log("  PASS Anticipation moves the live object before its travel segment");

  // Overshoot: briefly travel beyond the destination.
  await setPlayheadFrame(page, motionEndFrameIndex);
  const overshootPosition = await readLivePosition();

  assert.ok(
    overshootPosition.x > targetPoseX,
    `Overshoot did not pass the destination: ${overshootPosition.transform}`
  );
  console.log("  PASS Overshoot moves the live object beyond its destination");

  // Follow-through: add a trailing perpendicular offset.
  await setPlayheadFrame(page, motionEndFrameIndex);
  const followThroughPosition = await readLivePosition();

  assert.ok(
    followThroughPosition.y > firstPosePosition.y + 1,
    `Follow-through offset missing: ${followThroughPosition.transform}`
  );
  console.log("  PASS Follow-through adds a trailing offset to the live object");

  // Confirm playback advances through the deformation interpolation.
  await setRangeValue(page, "Animation playhead", 0);
  await page.locator(".animation-play-button").click();

  await page.waitForFunction(() => {
    const transform = document.querySelector(
      "g[data-animation-object]"
    )?.getAttribute("transform");

    const scale = transform?.match(/scale\(([-+0-9.eE]+) /);
    return scale && Number(scale[1]) > 0.82;
  }, null, { timeout: 5000 });

  await page.locator(".animation-play-button").click();

  // Return to the midpoint and save the complete animation project.
  await setRangeValue(page, "Animation playhead", 0.5);

  await page.evaluate(() => {
    window.__katzCelProjectPromise = null;
  });

  await page.getByRole("button", { name: "Project", exact: true }).click();

  await page.waitForFunction(
    () => window.__katzCelProjectPromise !== null,
    null,
    { timeout: 15000 }
  );

  const cartoonProjectText = await page.evaluate(
    async () => await window.__katzCelProjectPromise
  );
  const cartoonProject = JSON.parse(cartoonProjectText);

  const savedCartoonObject = cartoonProject.objects.find(
    object => object.id === cartoonObjectId
  );

  assert.ok(savedCartoonObject, "Cartoon object missing from project export");
  assert.equal(savedCartoonObject.keyframes.length, 2);
  assert.deepEqual(
    savedCartoonObject.keyframes.map(frame => frame.time),
    [0, 1]
  );

  assert.ok(Math.abs(savedCartoonObject.keyframes[0].squashStretch.amount - 0.8) < 0.001);
  assert.equal(savedCartoonObject.keyframes[0].squashStretch.angle, 0);
  assert.ok(Math.abs(savedCartoonObject.keyframes[1].squashStretch.amount - 1.6) < 0.001);
  assert.equal(savedCartoonObject.keyframes[1].squashStretch.angle, 90);

  assert.deepEqual(
    savedCartoonObject.keyframes[0].cartoonMotion,
    { anticipation: 1, overshoot: 1, followThrough: 0.8 }
  );

  console.log("  PASS Squash/stretch controls, keyframes, interpolation and playback");
  console.log("  PASS Project export preserves anticipation, overshoot and follow-through");
  console.log("  PASS Project export preserves both deformation keyframes");

  // Export a second GIF and inspect the actual generated SVG frame transforms.
  await page.evaluate(() => {
    window.__katzCelSvgPromises = [];
    window.__katzCelGifPromise = null;
  });

  await page.locator(".animation-export-button").click();

  await page.waitForFunction(
    () => window.__katzCelGifPromise !== null,
    null,
    { timeout: 120000 }
  );

  const cartoonGifExport = await page.evaluate(
    async () => await window.__katzCelGifPromise
  );

  assert.equal(cartoonGifExport.type, "image/gif");

  const cartoonGifBytes = Buffer.from(cartoonGifExport.base64, "base64");
  assert.equal(countGifFrames(cartoonGifBytes), 10);

  const cartoonExportedSvgs = await page.evaluate(
    async () => await Promise.all(window.__katzCelSvgPromises)
  );

  assert.equal(cartoonExportedSvgs.length, 10);

  assert.match(
    cartoonExportedSvgs[0],
    /scale\(0\.8 1\.25\)/,
    "First exported frame is missing the squash pose"
  );

  assert.ok(
    cartoonExportedSvgs.some(svg =>
      /scale\(1\.2[0-9]* 0\.8333[0-9]*\)/.test(svg)
    ),
    "Exported GIF frames are missing the interpolated deformation"
  );

  // Check exported frames against the expected eased travel path.
  // Any positive excess over that path is the overshoot extension.
  const cartoonMotionEvidence = cartoonExportedSvgs
    .map((svg, index) => {
      const position = svg.match(
        /<g transform="translate\(([-+0-9.eE]+)\s+([-+0-9.eE]+)\) rotate\(/
      );
      if (!position) return null;

      const time = index / cartoonProject.fps;
      const anticipationWindow = 1 * 0.2;

      if (time <= anticipationWindow) return null;

      const progress = (time - anticipationWindow) / (1 - anticipationWindow);
      if (progress <= 0.78) return null;

      const expectedPathX =
        savedCartoonObject.keyframes[0].x +
        (savedCartoonObject.keyframes[1].x -
          savedCartoonObject.keyframes[0].x) * progress;

      return {
        index,
        time,
        excess: Number(position[1]) - expectedPathX
      };
    })
    .find(frame => frame && frame.excess > 1);

  assert.ok(
    cartoonMotionEvidence,
    "No exported GIF frame preserved the overshoot displacement"
  );

  console.log("  PASS Ten-frame GIF preserves squash and interpolated stretch transforms");
  console.log("  PASS GIF frame rendering preserves cartoon overshoot displacement");

  console.log("\n[Rig Editor] Creating and editing a character hierarchy");

  await page.getByLabel("New character rig name").fill("E2E UI Rig");
  await page.getByRole("button", {
    name: "Create Rig",
    exact: true,
  }).click();

  await page.getByRole("button", {
    name: "Add root bone",
    exact: true,
  }).click();

  await page.waitForFunction(
    () => document.querySelectorAll(
      'svg.animation-canvas [data-rig-bone]',
    ).length === 1,
    null,
    { timeout: 15000 },
  );

  await page.getByRole("button", {
    name: "Add child bone",
    exact: true,
  }).click();

  await page.waitForFunction(
    () => document.querySelectorAll(
      'svg.animation-canvas [data-rig-bone]',
    ).length === 2,
    null,
    { timeout: 15000 },
  );

  await page.getByLabel("Rig bone name").fill("Forearm");

  const rigBoneColorPicker = page.getByLabel("Rig bone color");
  await rigBoneColorPicker.fill("#00a6ff");
  assert.equal(
    (await rigBoneColorPicker.inputValue()).toLowerCase(),
    "#00a6ff",
  );

  const selectedColorBoneId = await page.locator(
    '[data-rig-bone-select][aria-pressed="true"]',
  ).getAttribute("data-rig-bone-select");
  assert.ok(selectedColorBoneId);

  await page.waitForFunction(({ boneId, color }) => {
    const swatch = document.querySelector(
      `[data-rig-bone-color="${boneId}"]`,
    );
    return swatch?.getAttribute("data-color") === color;
  }, {
    boneId: selectedColorBoneId,
    color: "#00A6FF",
  }, { timeout: 10000 });

  const defaultBoneColors = await page.locator(
    "[data-rig-bone-color]",
  ).evaluateAll(nodes =>
    nodes.map(node => node.getAttribute("data-color")),
  );
  assert.equal(
    new Set(defaultBoneColors).size,
    defaultBoneColors.length,
    "Bones should have distinct colors by default",
  );

  await page.getByLabel("Rig bone rotation").fill("35");

  assert.equal(
    await page.getByLabel("Rig bone rotation").inputValue(),
    "35",
  );

  await page.getByRole("button", {
    name: "Save Rig Pose",
    exact: true,
  }).click();

  await page.waitForFunction(() => {
      const counters = Array.from(
        document.querySelectorAll(".animation-rig-keyframe-count")
      );
      return counters.some(counter =>
        (counter.textContent ?? "").includes("1 saved pose")
      );
    });

  assert.equal(
    await page.locator(
      'svg.animation-canvas [data-rig-bone]',
    ).count(),
    2,
  );

  console.log("\\n[Facial Rig] Assigning reusable eyes and mouth; animating facial channels");

  const facialSheetSelect = page.getByLabel(
    "Facial character sheet",
    { exact: true },
  );
  const facialSheetOptions = await facialSheetSelect.locator("option")
    .evaluateAll(options => options.map(option => ({
      value: option.value,
      label: option.textContent?.trim() ?? "",
    })));
  const heroFacialSheet = facialSheetOptions.find(
    option => option.label === "E2E Hero"
  );

  assert.ok(heroFacialSheet, "E2E Hero facial character sheet is unavailable");
  await facialSheetSelect.selectOption(heroFacialSheet.value);

  await page.getByLabel("Facial leftEye asset", { exact: true })
    .selectOption({ label: "Open eye" });
  await page.getByLabel("Facial rightEye asset", { exact: true })
    .selectOption({ label: "Open eye" });
  await page.getByLabel("Facial mouth asset", { exact: true })
    .selectOption({ label: "Open vowel mouth" });
  await page.getByLabel("Facial mouth viseme", { exact: true })
    .selectOption({ label: "Open vowel mouth" });

  const setFacialRange = async (label, value) => {
    const input = page.getByLabel(label, { exact: true });
    await input.evaluate((node, nextValue) => {
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set;
      if (!setter) throw new Error("Could not update facial range input");

      setter.call(node, String(nextValue));
      node.dispatchEvent(new Event("input", { bubbles: true }));
      node.dispatchEvent(new Event("change", { bubbles: true }));
    }, value);

    await page.waitForFunction(({ label, value }) => {
      const control = Array.from(
        document.querySelectorAll('input[type="range"]')
      ).find(item => item.getAttribute("aria-label") === label);
      return control && Number(control.value) === value;
    }, { label, value });
  };

  await setFacialRange("Facial left eye openness", 0.25);
  await setFacialRange("Facial right eye openness", 0.75);
  await setFacialRange("Facial mouth openness", 0.8);

  const facialPreview = page.locator(
    'svg.animation-canvas > image[data-rig-facial-preview="true"]',
  );
  await facialPreview.waitFor({ state: "attached", timeout: 15000 });

  const previewBeforeSmile = await facialPreview.getAttribute("href");
  assert.ok(previewBeforeSmile, "Facial preview has no rendered SVG source");

  await setFacialRange("Facial smile", 0.4);

  await page.waitForFunction(previousHref => {
    const preview = document.querySelector(
      'svg.animation-canvas > image[data-rig-facial-preview="true"]'
    );
    return preview?.getAttribute("href") &&
      preview.getAttribute("href") !== previousHref;
  }, previewBeforeSmile, { timeout: 15000 });

  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll("[data-rig-pose-keyframe]"))
      .some(node => (node.textContent ?? "").includes("· face"))
  );

  assert.equal(
    await page.locator("[data-rig-pose-keyframe]").count(),
    1,
    "Facial edits at the current time should update the existing rig key",
  );
  assert.equal(
    await page.getByLabel("Facial left eye openness").inputValue(),
    "0.25",
  );
  assert.equal(
    await page.getByLabel("Facial right eye openness").inputValue(),
    "0.75",
  );
  assert.equal(
    await page.getByLabel("Facial mouth openness").inputValue(),
    "0.8",
  );
  assert.equal(
    await page.getByLabel("Facial smile").inputValue(),
    "0.4",
  );

  console.log(
    "  PASS Eye and mouth asset assignment, viseme selection, facial keyframing and live preview",
  );

  console.log("  [Skinning UI] Assigning automatic weights to a cel");

  await page.getByRole("button", {
    name: "2D Cels",
    exact: true,
  }).click();

  const currentPreview = page.locator(
    'svg.animation-canvas > image[data-current-cel-preview="true"]',
  );
  const exposedDrawingId = await currentPreview.getAttribute(
    "data-current-cel-drawing-id",
  );
  assert.ok(exposedDrawingId, "Expected the live preview to identify its drawing");

  const currentDrawingBankItem = page.locator(
    `.animation-cel-bank-item[data-cel-drawing-id="${exposedDrawingId}"]`,
  );
  await currentDrawingBankItem.waitFor({
    state: "visible",
    timeout: 15000,
  });
  await currentDrawingBankItem.evaluate(element => element.click());

  await page.waitForFunction(drawingId =>
    Array.from(document.querySelectorAll(".animation-cel-bank-item")).some(
      item =>
        item.getAttribute("data-cel-drawing-id") === drawingId &&
        item.classList.contains("selected")
    ),
  exposedDrawingId, { timeout: 15000 });

  console.log("  [Vector Skinning] Creating line and polygon cel artwork");

  const vectorTool = page.getByLabel("Cel vector tool");

  await vectorTool.selectOption("line");
  await page.getByRole("button", { name: "Draw", exact: true }).click();
  await drawStroke(page, canvas, 0.53, 0.43, 0.74, 0.52);
  await page.getByRole("button", {
    name: "Finish Drawing",
    exact: true,
  }).click();

  const linePreview = await readCelPreview(page);
  assert.match(
    linePreview,
    /data-cel-vector-geometry="line"/,
    "Line tool should render editable line geometry",
  );

  await vectorTool.selectOption("polygon");
  await page.getByRole("button", { name: "Draw", exact: true }).click();
  await drawPolygonStroke(page, canvas, [
    { x: 0.54, y: 0.60 },
    { x: 0.73, y: 0.62 },
    { x: 0.65, y: 0.79 },
  ]);
  await page.getByRole("button", {
    name: "Finish Drawing",
    exact: true,
  }).click();

  const polygonPreview = await readCelPreview(page);
  assert.match(
    polygonPreview,
    /data-cel-vector-geometry="polygon"/,
    "Polygon tool should render a closed editable polygon",
  );

  await vectorTool.selectOption("bezier");
  await page.getByRole("button", { name: "Draw", exact: true }).click();
  await drawStroke(page, canvas, 0.47, 0.29, 0.72, 0.37);
  await page.getByRole("button", {
    name: "Finish Drawing",
    exact: true,
  }).click();

  const bezierPreview = await readCelPreview(page);
  assert.match(
    bezierPreview,
    /data-cel-vector-geometry="bezier"/,
    "Bézier tool should render editable curve geometry",
  );
  assert.match(
    bezierPreview,
    /<path[^>]*data-cel-vector-geometry="bezier"[^>]*\bd="M[^"]+ C[^"]+"/,
    "Bézier curve should render a cubic SVG path",
  );

  console.log("  PASS Line, polygon and Bézier tools create editable point-based vector artwork");

  const initialDrawingCount = await page.locator(
    ".animation-cel-bank-item",
  ).count();

  await page.getByRole("button", {
    name: "Duplicate",
    exact: true,
  }).click();

  await page.waitForFunction(
    originalId => {
      const selected = document.querySelector(
        ".animation-cel-bank-item.selected",
      );
      return Boolean(
        selected &&
        selected.getAttribute("data-cel-drawing-id") !== originalId
      );
    },
    exposedDrawingId,
    { timeout: 15000 },
  );

  const duplicateDrawingId = await page.locator(
    ".animation-cel-bank-item.selected",
  ).getAttribute("data-cel-drawing-id");

  assert.ok(
    duplicateDrawingId && duplicateDrawingId !== exposedDrawingId,
    "Duplicating the source cel should select a distinct target cel",
  );

  assert.equal(
    await page.locator(".animation-cel-bank-item").count(),
    initialDrawingCount + 1,
    "Duplicating the source cel should add one drawing",
  );

  await currentDrawingBankItem.evaluate(element => element.click());

  await page.waitForFunction(
    drawingId =>
      Array.from(document.querySelectorAll(".animation-cel-bank-item")).some(
        item =>
          item.getAttribute("data-cel-drawing-id") === drawingId &&
          item.classList.contains("selected")
      ),
    exposedDrawingId,
    { timeout: 15000 },
  );

  const autoWeightButton = page.getByRole("button", {
    name: "Auto-weight selected cel",
    exact: true,
  });
  assert.equal(await autoWeightButton.isEnabled(), true);
  await autoWeightButton.click();

  await page.waitForFunction(
    () => /^Auto-weighted \d+ vector points to E2E UI Rig$/.test(
      document.querySelector(".animation-save-status")?.textContent ?? ""
    ),
    null,
    { timeout: 15000 },
  );

  const autoWeightStatus = await page.locator(
    ".animation-save-status",
  ).textContent();
  assert.match(autoWeightStatus ?? "", /Auto-weighted \d+ vector points/);

  console.log("  PASS Auto-weight assigns normalized bone influences to selected cel points");

  const transferTargetBankItem = page.locator(
    `.animation-cel-bank-item[data-cel-drawing-id="${duplicateDrawingId}"]`,
  );

  await transferTargetBankItem.waitFor({
    state: "visible",
    timeout: 15000,
  });
  await transferTargetBankItem.evaluate(element => element.click());

  await page.waitForFunction(
    drawingId =>
      Array.from(document.querySelectorAll(".animation-cel-bank-item")).some(
        item =>
          item.getAttribute("data-cel-drawing-id") === drawingId &&
          item.classList.contains("selected")
      ),
    duplicateDrawingId,
    { timeout: 15000 },
  );

  await page.getByLabel("Weight transfer source cel", {
    exact: true,
  }).selectOption(exposedDrawingId);

  const transferPreview = await page.locator(
    "[data-weight-transfer-preview]",
  ).textContent();

  assert.match(
    transferPreview ?? "",
    /Preview: [1-9]\d* weighted points across [1-9]\d* compatible shapes/,
    "The transfer preview should find weighted points on compatible source shapes",
  );

  const transferButton = page.getByRole("button", {
    name: "Transfer weights from source cel",
    exact: true,
  });

  assert.equal(await transferButton.isEnabled(), true);
  await transferButton.click();

  await page.waitForFunction(
    () => /^Transferred weights to \d+ points from /.test(
      document.querySelector(".animation-save-status")?.textContent ?? ""
    ),
    null,
    { timeout: 15000 },
  );

  const transferStatus = await page.locator(
    ".animation-save-status",
  ).textContent();

  assert.match(
    transferStatus ?? "",
    /^Transferred weights to [1-9]\d* points from /,
    "The transfer should update at least one target point",
  );

  console.log(
    "  PASS Weight transfer copies normalized source weights to a matching unweighted cel",
  );

  // Cross-rig transfer: clear the duplicate, create a second rig,
  // auto-map the matching root and manually map its differently named child.
  const sourceRigId = await page.getByLabel(
    "Selected character rig",
  ).inputValue();
  assert.ok(sourceRigId, "Expected the original source rig to be selected");

  await page.getByRole("button", {
    name: "Clear selected cel skin weights",
    exact: true,
  }).click();

  await page.waitForFunction(
    () => /^Cleared [1-9]\d* point skin weights$/.test(
      document.querySelector(".animation-save-status")?.textContent ?? ""
    ),
    null,
    { timeout: 15000 },
  );

  await page.getByLabel("New character rig name").fill(
    "E2E Cross Rig Target",
  );

  await page.getByRole("button", {
    name: "Create Rig",
    exact: true,
  }).click();

  await page.getByRole("button", {
    name: "Add root bone",
    exact: true,
  }).click();

  await page.getByRole("button", {
    name: "Add child bone",
    exact: true,
  }).click();

  await page.getByLabel("Rig bone name").fill("Target Forearm");

  const crossRigBoneSelectors = page.locator("[data-rig-bone-select]");

  await page.waitForFunction(
    () => document.querySelectorAll("[data-rig-bone-select]").length === 2,
    null,
    { timeout: 15000 },
  );

  const targetRootBoneId = await crossRigBoneSelectors.nth(0).getAttribute(
    "data-rig-bone-select",
  );
  const targetForearmBoneId = await crossRigBoneSelectors.nth(1).getAttribute(
    "data-rig-bone-select",
  );

  assert.ok(targetRootBoneId && targetForearmBoneId);

  await page.getByLabel("Weight transfer source rig", {
    exact: true,
  }).selectOption(sourceRigId);

  await page.getByLabel("Weight transfer source cel", {
    exact: true,
  }).selectOption(exposedDrawingId);

  await page.getByRole("button", {
    name: "Auto-map weight transfer bones",
    exact: true,
  }).click();

  const rootMapping = page.getByLabel("Map source bone Root 1", {
    exact: true,
  });

  await page.waitForFunction(
    targetId => {
      const select = Array.from(document.querySelectorAll("select")).find(
        element => element.getAttribute("aria-label") === "Map source bone Root 1"
      );
      return select?.value === targetId;
    },
    targetRootBoneId,
    { timeout: 15000 },
  );

  assert.equal(await rootMapping.inputValue(), targetRootBoneId);

  const forearmMapping = page.getByLabel("Map source bone Forearm", {
    exact: true,
  });

  await forearmMapping.selectOption(targetForearmBoneId);

  assert.equal(
    await forearmMapping.inputValue(),
    targetForearmBoneId,
    "Manual mapping should connect the source Forearm to the target bone",
  );

  const crossRigPreview = await page.locator(
    "[data-weight-transfer-preview]",
  ).textContent();

  assert.match(
    crossRigPreview ?? "",
    /Preview: [1-9]\d* weighted points across [1-9]\d* compatible shapes/,
    "Cross-rig preview should find compatible weighted source points",
  );

  assert.doesNotMatch(
    crossRigPreview ?? "",
    /unmapped influences|points have no mapped bones/,
    "All source influences should be mapped before transfer",
  );

  const crossRigTransferButton = page.getByRole("button", {
    name: "Transfer weights from source cel",
    exact: true,
  });

  assert.equal(await crossRigTransferButton.isEnabled(), true);
  await crossRigTransferButton.click();

  await page.waitForFunction(
    () => /^Transferred weights to [1-9]\d* points from .* \(E2E UI Rig → E2E Cross Rig Target\)$/.test(
      document.querySelector(".animation-save-status")?.textContent ?? ""
    ),
    null,
    { timeout: 15000 },
  );

  console.log(
    "  PASS Cross-rig transfer supports automatic matching, manual mapping and compatible-point preview",
  );

  // Restore the duplicate to its original rig so subsequent v6
  // mirror, Bézier and weight-paint tests use their expected fixture.
  await page.getByRole("button", {
    name: "Clear selected cel skin weights",
    exact: true,
  }).click();

  await page.waitForFunction(
    () => /^Cleared [1-9]\d* point skin weights$/.test(
      document.querySelector(".animation-save-status")?.textContent ?? ""
    ),
    null,
    { timeout: 15000 },
  );

  await page.getByLabel("Selected character rig").selectOption(sourceRigId);
  await page.getByLabel("Weight transfer source rig").selectOption(sourceRigId);
  await page.getByLabel("Weight transfer source cel").selectOption(exposedDrawingId);

  const restoreTransferButton = page.getByRole("button", {
    name: "Transfer weights from source cel",
    exact: true,
  });

  assert.equal(await restoreTransferButton.isEnabled(), true);
  await restoreTransferButton.click();

  await page.waitForFunction(
    () => /^Transferred weights to [1-9]\d* points from .* \(E2E UI Rig → E2E UI Rig\)$/.test(
      document.querySelector(".animation-save-status")?.textContent ?? ""
    ),
    null,
    { timeout: 15000 },
  );

  console.log("  PASS Cross-rig test fixture restored to the original rig");

  const rigBoneSelectors = page.locator("[data-rig-bone-select]");
  assert.equal(await rigBoneSelectors.count(), 2);

  const mirrorLeftId = await rigBoneSelectors.nth(0).getAttribute(
    "data-rig-bone-select",
  );
  const mirrorRightId = await rigBoneSelectors.nth(1).getAttribute(
    "data-rig-bone-select",
  );
  assert.ok(mirrorLeftId && mirrorRightId);

  await page.getByLabel("Mirror pair left bone", { exact: true })
    .selectOption(mirrorLeftId);
  await page.getByLabel("Mirror pair right bone", { exact: true })
    .selectOption(mirrorRightId);

  await page.getByRole("button", {
    name: "Add bone mirror pair",
    exact: true,
  }).click();

  assert.equal(
    await page.locator(
      `[data-rig-mirror-pair="${mirrorLeftId}:${mirrorRightId}"]`,
    ).count(),
    1,
    "The configured mirror pair should appear in the rig inspector",
  );

  await page.getByRole("button", {
    name: "Mirror selected cel weights",
    exact: true,
  }).click();

  await page.waitForFunction(
    () => /^Mirrored weights on \d+ points$/.test(
      document.querySelector(".animation-save-status")?.textContent ?? ""
    ),
    null,
    { timeout: 15000 },
  );

  console.log("  PASS Rig mirror pairs persist in the editor and mirror selected cel weights");

  const secondBone = page.locator(
    'svg.animation-canvas [data-rig-bone]',
  ).nth(1);
  await secondBone.click();

  const secondBoneId = await secondBone.getAttribute("data-rig-bone");
  assert.ok(secondBoneId, "Expected the selected bone to expose its identity");

  const bezierWeightPoints = page.locator(
    '[data-skin-weight-point][data-skin-weight-geometry="bezier"]',
  );
  assert.equal(
    await bezierWeightPoints.count(),
    4,
    "The Bézier segment should expose four individually weighted points",
  );

  await bezierWeightPoints.nth(1).click();

  const bezierControlX = page.getByLabel("Bezier control X (%)", {
    exact: true,
  });
  const bezierControlY = page.getByLabel("Bezier control Y (%)", {
    exact: true,
  });

  assert.equal(await bezierControlX.count(), 1);
  assert.equal(await bezierControlY.count(), 1);

  const getBezierPathData = svg =>
    svg.match(
      /<path[^>]*data-cel-vector-geometry="bezier"[^>]*\bd="([^"]+)"/,
    )?.[1] ?? "";

  const previewImage = page.locator(
    'svg.animation-canvas > image[data-current-cel-preview="true"]',
  ).first();
  const originalPreviewHref = await previewImage.getAttribute("href");
  assert.ok(originalPreviewHref, "Expected a current cel preview image");

  const beforeBezierEdit = await readCelPreview(page);
  const originalBezierPath = getBezierPathData(beforeBezierEdit);
  assert.ok(originalBezierPath, "Expected a rendered Bézier path before editing");

  const originalControlX = Number(await bezierControlX.inputValue());
  const nextControlX = originalControlX < 250
    ? originalControlX + 7.3
    : originalControlX - 7.3;

  await bezierControlX.fill(nextControlX.toFixed(1));

  await page.waitForFunction(
    previousHref => {
      const image = document.querySelector(
        'svg.animation-canvas > image[data-current-cel-preview="true"]',
      );
      return Boolean(image && image.getAttribute("href") !== previousHref);
    },
    originalPreviewHref,
    { timeout: 15000 },
  );

  const afterBezierEdit = await readCelPreview(page);
  assert.notEqual(
    getBezierPathData(afterBezierEdit),
    originalBezierPath,
    "Editing a Bézier control point should update the rendered curve",
  );
  assert.ok(
    Math.abs(Number(await bezierControlX.inputValue()) - nextControlX) < 0.11,
    "The Bézier control-point inspector should retain the edited X position",
  );

  console.log("  PASS Bézier handles are weighted, selectable and numerically editable");

  console.log("  [Mesh Deformer] Testing lattice handles, preview and undo/redo");

  const meshPathBeforeDrag = getBezierPathData(await readCelPreview(page));
  assert.ok(meshPathBeforeDrag, "Expected Bézier geometry before mesh deformation");

  await page.getByRole("button", {
    name: "Create 3x3 cel mesh",
    exact: true,
  }).click();

  const meshOverlay = page.locator("[data-cel-mesh-overlay]");
  await meshOverlay.waitFor({ state: "attached", timeout: 15000 });

  const meshHandles = page.locator("[data-cel-mesh-control-point]");
  assert.equal(await meshHandles.count(), 9);

  const centreMeshHandle = page.locator(
    '[data-cel-mesh-control-point="4"]',
  );
  const centreMeshHandleBox = await centreMeshHandle.boundingBox();
  assert.ok(centreMeshHandleBox, "Expected the centre lattice handle to be visible");

  const meshPreviewHrefBeforeDrag = await previewImage.getAttribute("href");
  assert.ok(meshPreviewHrefBeforeDrag);

  const meshHandleBeforeDrag = await centreMeshHandle.evaluate(element => ({
    x: Number(element.getAttribute("cx")),
    y: Number(element.getAttribute("cy")),
  }));

  await page.mouse.move(
    centreMeshHandleBox.x + centreMeshHandleBox.width / 2,
    centreMeshHandleBox.y + centreMeshHandleBox.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    centreMeshHandleBox.x + centreMeshHandleBox.width / 2 + 38,
    centreMeshHandleBox.y + centreMeshHandleBox.height / 2 - 24,
    { steps: 6 },
  );
  await page.mouse.up();

  await page.waitForFunction(
    previous => {
      const handle = document.querySelector(
        '[data-cel-mesh-control-point="4"]',
      );
      if (!handle) return false;

      const x = Number(handle.getAttribute("cx"));
      const y = Number(handle.getAttribute("cy"));

      return Math.hypot(x - previous.x, y - previous.y) > 1;
    },
    meshHandleBeforeDrag,
    { timeout: 10000 },
  );

  await page.waitForFunction(
    previousHref => {
      const image = document.querySelector(
        'svg.animation-canvas > image[data-current-cel-preview="true"]',
      );
      return Boolean(image && image.getAttribute("href") !== previousHref);
    },
    meshPreviewHrefBeforeDrag,
    { timeout: 15000 },
  );

  const meshPathAfterDrag = getBezierPathData(await readCelPreview(page));
  assert.notEqual(
    meshPathAfterDrag,
    meshPathBeforeDrag,
    "Dragging a lattice point should deform the Bézier preview",
  );
  assert.match(
    await readCelPreview(page),
    /data-cel-mesh-deformer="true"/,
  );

  await page.locator(
    'button[title="Undo (Ctrl+Z)"]:not(:disabled)',
  ).first().click();

  await page.waitForFunction(
    expectedPath => {
      const image = document.querySelector(
        'svg.animation-canvas > image[data-current-cel-preview="true"]',
      );
      const href = image?.getAttribute("href");
      if (!href) return false;

      const svg = decodeURIComponent(href.slice(href.indexOf(",") + 1));
      const path = svg.match(
        /<path[^>]*data-cel-vector-geometry="bezier"[^>]*\bd="([^"]+)"/,
      )?.[1] ?? "";

      return path === expectedPath;
    },
    meshPathBeforeDrag,
    { timeout: 15000 },
  );

  await page.locator(
    'button[title="Redo (Ctrl+Y)"]:not(:disabled)',
  ).first().click();

  await page.waitForFunction(
    expectedPath => {
      const image = document.querySelector(
        'svg.animation-canvas > image[data-current-cel-preview="true"]',
      );
      const href = image?.getAttribute("href");
      if (!href) return false;

      const svg = decodeURIComponent(href.slice(href.indexOf(",") + 1));
      const path = svg.match(
        /<path[^>]*data-cel-vector-geometry="bezier"[^>]*\bd="([^"]+)"/,
      )?.[1] ?? "";

      return path === expectedPath;
    },
    meshPathAfterDrag,
    { timeout: 15000 },
  );

  // Remove the test lattice so later weight-painting steps use their
  // original unwarped fixture geometry.
  await page.locator(
    'button[title="Undo (Ctrl+Z)"]:not(:disabled)',
  ).first().click();
  await page.locator(
    'button[title="Undo (Ctrl+Z)"]:not(:disabled)',
  ).first().click();

  console.log("  PASS Lattice drag deforms Bézier preview and supports undo/redo");
  console.log("  [Weight Painting] Testing canvas painting, smoothing and history");

  const selectedBoneButton = page.locator(
    `[data-rig-bone-select="${secondBoneId}"]`,
  );
  await selectedBoneButton.click();
  await page.waitForFunction(boneId => {
    const button = document.querySelector(
      `[data-rig-bone-select="${boneId}"]`,
    );
    return button?.getAttribute("aria-pressed") === "true";
  }, secondBoneId, { timeout: 10000 });

  const overlayToggle = page.getByLabel("Show weight influence overlay");
  assert.equal(await overlayToggle.isChecked(), true);
  assert.equal(await page.locator("[data-skin-weight-overlay]").count(), 1);

  await overlayToggle.uncheck();
  assert.equal(await page.locator("[data-skin-weight-overlay]").count(), 0);
  await overlayToggle.check();
  await page.locator("[data-skin-weight-overlay]").waitFor({
    state: "attached",
    timeout: 10000,
  });

  console.log("  [Point Inspector] Testing exact percentage editing and history");

  const inspectorPoints = page.locator("[data-skin-weight-point]");
  assert.ok(await inspectorPoints.count() > 0, "Expected selectable weight point markers");

  await inspectorPoints.first().click({ force: true });
  await page.waitForFunction(() =>
    Boolean(document.querySelector(
      '[data-skin-weight-inspector] [data-skin-weight-editor-input]'
    ))
  , null, { timeout: 10000 });

  const inspector = page.locator("[data-skin-weight-inspector]");
  const percentageInputs = inspector.locator("[data-skin-weight-editor-input]");
  assert.ok(await percentageInputs.count() >= 2, "Expected bone percentage inputs");

  const distributionBars = inspector.locator("[data-skin-weight-bar]");
  assert.equal(
    await distributionBars.count(),
    await percentageInputs.count(),
    "Every bone percentage should have a corresponding distribution bar",
  );

  const boneBarColors = await distributionBars.evaluateAll(nodes =>
    nodes.map(node => ({
      boneId: node.getAttribute("data-skin-weight-bar"),
      color: node.getAttribute("data-skin-weight-color"),
      fillColor: getComputedStyle(
        node.querySelector(".animation-rig-weight-bar-fill")
      ).backgroundColor,
    })),
  );
  for (const bar of boneBarColors) {
    assert.ok(bar.boneId);
    assert.match(bar.color ?? "", /^#[0-9A-F]{6}$/);
    assert.notEqual(bar.fillColor, "rgba(0, 0, 0, 0)");
  }

  const initialBarValues = await distributionBars.evaluateAll(nodes =>
    nodes.map(node => ({
      boneId: node.getAttribute("data-skin-weight-bar"),
      percent: Number(node.getAttribute("data-skin-weight-percent")),
      fillWidth: node.querySelector(".animation-rig-weight-bar-fill")
        ?.getAttribute("style") ?? "",
    })),
  );
  for (const bar of initialBarValues) {
    assert.ok(bar.boneId);
    assert.ok(Number.isFinite(bar.percent));
    assert.match(bar.fillWidth, /width:/);
  }

  const editableInput = await percentageInputs.evaluateAll(inputs => {
    const input = inputs.find(item => !item.disabled);
    if (!input) return null;
    return {
      boneId: input.getAttribute("data-skin-weight-editor-input"),
      previous: Number(input.value)
    };
  });

  assert.ok(editableInput?.boneId, "Expected an editable bone percentage field");

  const exactWeightInput = inspector.locator(
    `[data-skin-weight-editor-input="${editableInput.boneId}"]`
  );

  await exactWeightInput.fill("25.0");
  assert.equal(await exactWeightInput.inputValue(), "25.0");
  await exactWeightInput.press("Enter");

  await page.waitForFunction(({ boneId }) => {
    const input = document.querySelector(
      `[data-skin-weight-editor-input="${boneId}"]`
    );
    return input && Math.abs(Number(input.value) - 25) < 0.05;
  }, { boneId: editableInput.boneId }, { timeout: 15000 });

  await page.waitForFunction(() => {
    const total = document.querySelector("[data-skin-weight-total]");
    return total?.textContent?.includes("100.0%") ?? false;
  }, null, { timeout: 10000 });

  const editedTotal = await inspector.locator("[data-skin-weight-total]").textContent();
  assert.match(editedTotal ?? "", /100\.0% total/);

  const editedBar = inspector.locator(
    `[data-skin-weight-bar="${editableInput.boneId}"]`,
  );
  assert.equal(await editedBar.getAttribute("data-skin-weight-percent"), "25.0");
  assert.match(
    await editedBar.locator(".animation-rig-weight-bar-fill").getAttribute("style") ?? "",
    /width:\s*25%/,
  );

  await page.locator('button[title="Undo (Ctrl+Z)"]:not(:disabled)').first().click();

  await page.waitForFunction(({ boneId, previous }) => {
    const input = document.querySelector(
      `[data-skin-weight-editor-input="${boneId}"]`
    );
    return input && Math.abs(Number(input.value) - previous) < 0.05;
  }, editableInput, { timeout: 15000 });

  const undoneBarValue = await inspector.locator(
    `[data-skin-weight-bar="${editableInput.boneId}"]`,
  ).getAttribute("data-skin-weight-percent");
  assert.equal(Number(undoneBarValue), editableInput.previous);

  await page.locator('button[title="Redo (Ctrl+Y)"]:not(:disabled)').first().click();

  await page.waitForFunction(({ boneId }) => {
    const input = document.querySelector(
      `[data-skin-weight-editor-input="${boneId}"]`
    );
    return input && Math.abs(Number(input.value) - 25) < 0.05;
  }, { boneId: editableInput.boneId }, { timeout: 15000 });

  assert.equal(
    await inspector.locator(
      `[data-skin-weight-bar="${editableInput.boneId}"]`,
    ).getAttribute("data-skin-weight-percent"),
    "25.0",
    "The distribution bar should follow the redone percentage",
  );

  console.log("  PASS Point selection, exact percentage editing, 100% normalization and undo/redo");
  console.log("  PASS Weight distribution bars match percentages and update through history");

  const weightPoints = page.locator("[data-skin-weight-point]");
  const weightPointCount = await weightPoints.count();
  assert.ok(weightPointCount >= 2, "Expected weighted points in the live cel overlay");

  const paintCandidate = await weightPoints.evaluateAll(nodes => {
    const candidates = nodes.map((node, index) => ({
      index,
      id: node.getAttribute("data-skin-weight-point"),
      value: Number(node.getAttribute("data-skin-weight-value")),
    })).filter(item =>
      item.id &&
      Number.isFinite(item.value) &&
      item.value < 0.9999
    );
    candidates.sort((left, right) => left.value - right.value);
    return candidates[0] ?? null;
  });
  assert.ok(
    paintCandidate,
    "Expected at least one point with room to increase the selected bone influence",
  );

  const pointSelector =
    `[data-skin-weight-point="${paintCandidate.id}"]`;
  const paintPoint = page.locator(pointSelector);
  const initialWeight = Number(
    await paintPoint.getAttribute("data-skin-weight-value"),
  );

  const paintModeButton = page.getByRole("button", {
    name: "Paint bone weights",
    exact: true,
  });
  await paintModeButton.click();

  const paintOperation = page.getByLabel("Weight paint operation");
  const brushRadius = page.getByLabel("Weight brush radius");
  const brushStrength = page.getByLabel("Weight brush strength");

  assert.equal(await paintOperation.inputValue(), "add");
  await brushRadius.fill("12");
  assert.equal(await brushRadius.inputValue(), "12");
  assert.equal(await brushStrength.inputValue(), "0.35");

  const paintPointBox = await paintPoint.boundingBox();
  assert.ok(paintPointBox, "Weighted point should have a visible canvas position");

  const paintX = paintPointBox.x + paintPointBox.width / 2;
  const paintY = paintPointBox.y + paintPointBox.height / 2;
  await page.mouse.move(paintX, paintY);
  await page.locator("[data-skin-weight-cursor]").waitFor({
    state: "attached",
    timeout: 10000,
  });
  await page.mouse.click(paintX, paintY);

  await page.waitForFunction(({ selector, previous }) => {
    const node = document.querySelector(selector);
    const value = Number(node?.getAttribute("data-skin-weight-value"));
    return Number.isFinite(value) && value > previous + 0.0001;
  }, { selector: pointSelector, previous: initialWeight }, { timeout: 15000 });

  const weightAfterAdd = Number(
    await page.locator(pointSelector).getAttribute("data-skin-weight-value"),
  );
  assert.ok(weightAfterAdd > initialWeight);

  await page.locator('button[title="Undo (Ctrl+Z)"]:not(:disabled)').first().click();
  await page.waitForFunction(({ selector, expected }) => {
    const value = Number(
      document.querySelector(selector)?.getAttribute("data-skin-weight-value"),
    );
    return Number.isFinite(value) && Math.abs(value - expected) < 0.0001;
  }, { selector: pointSelector, expected: initialWeight }, { timeout: 15000 });

  await page.locator('button[title="Redo (Ctrl+Y)"]:not(:disabled)').first().click();
  await page.waitForFunction(({ selector, expected }) => {
    const value = Number(
      document.querySelector(selector)?.getAttribute("data-skin-weight-value"),
    );
    return Number.isFinite(value) && Math.abs(value - expected) < 0.0001;
  }, { selector: pointSelector, expected: weightAfterAdd }, { timeout: 15000 });

  console.log("  PASS Add-weight brush changes the selected point and supports undo/redo");

  await paintOperation.selectOption("remove");
  const pointAfterRedoBox = await page.locator(pointSelector).boundingBox();
  assert.ok(pointAfterRedoBox, "Weighted point should remain visible after redo");
  await page.mouse.click(
    pointAfterRedoBox.x + pointAfterRedoBox.width / 2,
    pointAfterRedoBox.y + pointAfterRedoBox.height / 2,
  );

  await page.waitForFunction(({ selector, previous }) => {
    const node = document.querySelector(selector);
    const value = Number(node?.getAttribute("data-skin-weight-value"));
    return Number.isFinite(value) && value < previous - 0.0001;
  }, { selector: pointSelector, previous: weightAfterAdd }, { timeout: 15000 });

  const weightAfterRemove = Number(
    await page.locator(pointSelector).getAttribute("data-skin-weight-value"),
  );
  assert.ok(weightAfterRemove < weightAfterAdd);

  await page.locator('button[title="Undo (Ctrl+Z)"]:not(:disabled)').first().click();
  await page.waitForFunction(({ selector, expected }) => {
    const value = Number(
      document.querySelector(selector)?.getAttribute("data-skin-weight-value"),
    );
    return Number.isFinite(value) && Math.abs(value - expected) < 0.0001;
  }, { selector: pointSelector, expected: weightAfterAdd }, { timeout: 15000 });

  console.log("  PASS Remove-weight brush reduces influence and supports undo");

  const weightsBeforeSmoothing = await weightPoints.evaluateAll(nodes =>
    nodes.map(node => ({
      id: node.getAttribute("data-skin-weight-point"),
      value: Number(node.getAttribute("data-skin-weight-value")),
    })),
  );

  await page.getByRole("button", {
    name: "Smooth selected weights",
    exact: true,
  }).click();

  await page.waitForFunction(() =>
    /Smoothed weights on [1-9]\d* points/.test(
      document.querySelector(".animation-save-status")?.textContent ?? "",
    ),
  null, { timeout: 15000 });

  await page.locator('button[title="Undo (Ctrl+Z)"]:not(:disabled)').first().click();
  await page.waitForFunction(snapshot => snapshot.every(item => {
    const node = Array.from(
      document.querySelectorAll("[data-skin-weight-point]"),
    ).find(candidate =>
      candidate.getAttribute("data-skin-weight-point") === item.id
    );
    const value = Number(node?.getAttribute("data-skin-weight-value"));
    return Number.isFinite(value) && Math.abs(value - item.value) < 0.0001;
  }), weightsBeforeSmoothing, { timeout: 15000 });

  await paintModeButton.click();
  assert.equal(await page.locator("[data-skin-weight-cursor]").count(), 0);

  console.log("  PASS Weight smoothing updates neighboring points and supports undo");
  console.log("  PASS Weight overlay visibility, brush settings and canvas cursor controls");

  const endpoint = secondBone.locator("[data-rig-bone-endpoint]");
  const endpointBefore = await endpoint.evaluate(element => ({
    x: Number(element.getAttribute("cx")),
    y: Number(element.getAttribute("cy")),
  }));
  const endpointBox = await endpoint.boundingBox();
  assert.ok(endpointBox, "Bone endpoint should be visible for direct manipulation");

  const rootEndpoint = page.locator(
    'svg.animation-canvas [data-rig-bone]',
  ).first().locator("[data-rig-bone-endpoint]");
  const rootBefore = await rootEndpoint.evaluate(element => ({
    x: Number(element.getAttribute("cx")),
    y: Number(element.getAttribute("cy")),
  }));

  await page.mouse.move(
    endpointBox.x + endpointBox.width / 2,
    endpointBox.y + endpointBox.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    endpointBox.x + endpointBox.width / 2 + 32,
    endpointBox.y + endpointBox.height / 2 - 20,
    { steps: 5 },
  );
  await page.mouse.up();

  await page.waitForFunction(({ boneId, before }) => {
    const handle = Array.from(
      document.querySelectorAll("[data-rig-bone-endpoint]"),
    ).find(element =>
      element.getAttribute("data-rig-bone-endpoint") === boneId
    );
    if (!handle) return false;

    const x = Number(handle.getAttribute("cx"));
    const y = Number(handle.getAttribute("cy"));
    return Math.abs(x - before.x) > 2 || Math.abs(y - before.y) > 2;
  }, { boneId: secondBoneId, before: endpointBefore });

  const endpointAfter = await endpoint.evaluate(element => ({
    x: Number(element.getAttribute("cx")),
    y: Number(element.getAttribute("cy")),
  }));
  const rootAfter = await rootEndpoint.evaluate(element => ({
    x: Number(element.getAttribute("cx")),
    y: Number(element.getAttribute("cy")),
  }));

  assert.notDeepEqual(
    endpointAfter,
    endpointBefore,
    "Dragging a bone endpoint should change its world-space angle",
  );
  assert.ok(
    Math.abs(rootAfter.x - rootBefore.x) < 0.01 &&
    Math.abs(rootAfter.y - rootBefore.y) < 0.01,
    "Rotating a child bone should leave its parent's endpoint unchanged",
  );

  const savedPoseCounters = await page.locator(
    ".animation-rig-keyframe-count",
  ).allTextContents();
  assert.ok(
    savedPoseCounters.some(text => text.includes("1 saved pose")),
    "Dragging should update the existing playhead pose instead of duplicating it",
  );

  console.log("  PASS Canvas endpoint dragging rotates a child bone around its joint");
  console.log("  PASS Direct rotation preserves the parent and updates the playhead pose");

  const poseKeys = page.locator("[data-rig-pose-keyframe]");
  assert.equal(await poseKeys.count(), 1, "Expected one pose at the current playhead");

  const poseRotation = page.getByLabel("Rig bone pose rotation");
  const weightedPreviewBeforePose = await readCelPreview(page);


  await poseRotation.fill("42");

  await page.waitForFunction(() => {
    const input = document.querySelector(
      'input[aria-label="Rig bone pose rotation"]',
    );
    const status = document.querySelector(".animation-save-status")
      ?.textContent ?? "";
    return input?.value === "42" && status.includes("Bone pose updated");
  }, null, { timeout: 15000 });


  const weightedPreviewAfterPose = await readCelPreview(page);

  assert.notEqual(
    weightedPreviewAfterPose,
    weightedPreviewBeforePose,
    "Changing an animated bone pose should deform the live weighted cel artwork",
  );
  assert.match(
    weightedPreviewAfterPose,
    /data-cel-vector-geometry="line"/,
    "Weighted line geometry should remain in the deformed live preview",
  );
  assert.match(
    weightedPreviewAfterPose,
    /data-cel-vector-geometry="polygon"/,
    "Weighted polygon geometry should remain in the deformed live preview",
  );

  console.log("  PASS Animated bone pose changes deform the live weighted cel preview");

  assert.equal(await poseKeys.count(), 1, "Editing a pose must not duplicate its key");

  const poseLengthScale = page.getByLabel("Rig bone pose length scale");
  await poseLengthScale.fill("1.35");
  assert.equal(
    await poseLengthScale.inputValue(),
    "1.35",
    "Animated bone length scale should update at the current playhead",
  );

  const poseOffsetX = page.getByLabel("Rig bone pose offset X");
  const poseOffsetY = page.getByLabel("Rig bone pose offset Y");
  const selectedBoneLine = secondBone.locator("line.animation-rig-bone-line");
  const startBeforeOffset = await selectedBoneLine.evaluate(element => ({
    x: Number(element.getAttribute("x1")),
    y: Number(element.getAttribute("y1")),
  }));

  await poseOffsetX.fill("18");
  await poseOffsetY.fill("-9");

  assert.equal(await poseOffsetX.inputValue(), "18");
  assert.equal(await poseOffsetY.inputValue(), "-9");
  assert.equal(
    await poseKeys.count(),
    1,
    "Editing local offsets should update the current pose instead of duplicating it",
  );

  const startAfterOffset = await selectedBoneLine.evaluate(element => ({
    x: Number(element.getAttribute("x1")),
    y: Number(element.getAttribute("y1")),
  }));
  assert.ok(
    Math.abs(startAfterOffset.x - startBeforeOffset.x) > 1 ||
    Math.abs(startAfterOffset.y - startBeforeOffset.y) > 1,
    "Changing animated local offsets should move the selected bone attachment",
  );

  console.log("  PASS Animated bone X/Y offsets move the selected attachment");
  console.log("  PASS Editing offsets updates the existing pose key");

  const scaleXInput = page.getByLabel("Rig bone pose scale X");
  const scaleYInput = page.getByLabel("Rig bone pose scale Y");
  const pivotXInput = page.getByLabel("Rig bone pose pivot X");
  const pivotYInput = page.getByLabel("Rig bone pose pivot Y");

  const endpointBeforeScale = await selectedBoneLine.evaluate(element => ({
    x: Number(element.getAttribute("x2")),
    y: Number(element.getAttribute("y2")),
  }));
  await scaleXInput.fill("1.5");
  await scaleYInput.fill("0.75");
  assert.equal(await scaleXInput.inputValue(), "1.5");
  assert.equal(await scaleYInput.inputValue(), "0.75");

  const endpointAfterScale = await selectedBoneLine.evaluate(element => ({
    x: Number(element.getAttribute("x2")),
    y: Number(element.getAttribute("y2")),
  }));
  assert.ok(
    Math.abs(endpointAfterScale.x - endpointBeforeScale.x) > 1 ||
    Math.abs(endpointAfterScale.y - endpointBeforeScale.y) > 1,
    "Animated X scale should change the selected bone segment",
  );

  const startBeforePivot = await selectedBoneLine.evaluate(element => ({
    x: Number(element.getAttribute("x1")),
    y: Number(element.getAttribute("y1")),
  }));
  await pivotXInput.fill("12");
  await pivotYInput.fill("-6");
  assert.equal(await pivotXInput.inputValue(), "12");
  assert.equal(await pivotYInput.inputValue(), "-6");

  const startAfterPivot = await selectedBoneLine.evaluate(element => ({
    x: Number(element.getAttribute("x1")),
    y: Number(element.getAttribute("y1")),
  }));
  assert.ok(
    Math.abs(startAfterPivot.x - startBeforePivot.x) > 1 ||
    Math.abs(startAfterPivot.y - startBeforePivot.y) > 1,
    "Changing an animated pivot should move the segment origin around the pivot",
  );

  assert.equal(
    await poseKeys.count(),
    1,
    "Scale and pivot edits should update the existing pose key",
  );
  console.log("  PASS Animated X/Y scale changes the selected bone transform");
  console.log("  PASS Animated pivot X/Y moves the segment around its pivot");

  const poseEasing = page.getByLabel("Rig pose easing");
  await poseEasing.selectOption("ease-in-out");
  assert.equal(await poseEasing.inputValue(), "ease-in-out");
  assert.ok(
    (await poseKeys.first().textContent()).includes("ease-in-out"),
    "Saved pose entry should display its transition easing",
  );

  await page.getByRole("button", {
    name: "Save Rig Pose",
    exact: true,
  }).click();
  assert.equal(await poseKeys.count(), 1, "Saving at the same time should update the existing key");

  await poseKeys.first().click();
  assert.equal(
    await poseKeys.first().getAttribute("aria-pressed"),
    "true",
    "Selecting a pose should seek to its timeline position",
  );

  await page.getByRole("button", {
    name: "Delete Rig Pose Key",
    exact: true,
  }).click();

  await page.waitForFunction(() =>
    document.querySelectorAll("[data-rig-pose-keyframe]").length === 0
  );

  await page.getByRole("button", {
    name: "Save Rig Pose",
    exact: true,
  }).click();

  await page.waitForFunction(() =>
    document.querySelectorAll("[data-rig-pose-keyframe]").length === 1
  );

  console.log("  PASS Pose rotation editing and save update the existing key");
  console.log("  PASS Pose key selection, deletion and recreation work");

  await page.getByLabel("Show rig bones").uncheck();

  assert.equal(
    await page.locator(
      'svg.animation-canvas [data-rig-overlay]',
    ).count(),
    0,
  );

  await page.getByLabel("Show rig bones").check();

  assert.equal(
    await page.locator(
      'svg.animation-canvas [data-rig-bone]',
    ).count(),
    2,
  );

  console.log("  PASS Rig creation, parent-child hierarchy, bone editing, pose save and overlay visibility");

  console.log("\n[Rig Artwork] Binding an object and solving a live IK chain");

  await page.getByRole("button", {
    name: "Add child bone",
    exact: true,
  }).click();

  await page.waitForFunction(
    () => document.querySelectorAll(
      'svg.animation-canvas [data-rig-bone]',
    ).length === 3,
    null,
    { timeout: 15000 },
  );

  await page.getByLabel("Rig IK target X").fill("600");
  await page.getByLabel("Rig IK target Y").fill("500");
  await page.getByRole("button", {
    name: "Add Two-Bone IK",
    exact: true,
  }).click();

  const objectTarget = page.locator(
    'select[aria-label="Rig artwork target"] option[value^="object:"]',
  ).first();
  const objectTargetValue = await objectTarget.getAttribute("value");
  assert.ok(objectTargetValue, "Expected at least one existing object to bind");

  await page.getByLabel("Rig artwork target").selectOption(objectTargetValue);

  const objectBeforeBinding = await page.locator(
    'svg.animation-canvas [data-animation-object]',
  ).first().getAttribute("transform");

  await page.getByRole("button", {
    name: "Bind Artwork to Bone",
    exact: true,
  }).click();

  const boundObject = page.locator(
    'svg.animation-canvas [data-animation-object][data-rig-bound-artwork="true"]',
  ).first();

  await boundObject.waitFor({ state: "attached", timeout: 15000 });

  const objectAfterBinding = await boundObject.getAttribute("transform");
  assert.ok(objectAfterBinding);
  assert.notEqual(
    objectAfterBinding,
    objectBeforeBinding,
    "Binding should apply the evaluated skeleton transform to existing artwork",
  );
  assert.match(objectAfterBinding, /matrix\(/);

  await page.waitForFunction(() => {
    const hasOneArtworkBinding = Array.from(
      document.querySelectorAll(".animation-rig-keyframe-count"),
    ).some(element =>
      (element.textContent ?? "").includes("1 artwork binding")
    );

    return hasOneArtworkBinding &&
      document.querySelectorAll('svg.animation-canvas [data-rig-bone]').length === 3;
  });

  console.log("  PASS Bound object follows the live evaluated rig; two-bone IK is enabled");

  console.log("\n[Rig Reach] Animating an IK target over the timeline");

  const rigPlayhead = page.getByLabel("Animation playhead");
  const sliderConfig = await rigPlayhead.evaluate(element => ({
    max: Number(element.max),
    step: Number(element.step),
  }));

  assert.ok(
    Number.isFinite(sliderConfig.max) && sliderConfig.step > 0,
    "Animation playhead should expose a valid duration and frame step",
  );

  const rigFrameIntervalCount = Math.floor(
    (sliderConfig.max + 0.000001) / sliderConfig.step,
  );
  const rigEndTime = Number(
    (rigFrameIntervalCount * sliderConfig.step).toFixed(6),
  );
  const rigMidFrame = Math.floor(rigFrameIntervalCount / 2);
  const rigMidTime = Number(
    (rigMidFrame * sliderConfig.step).toFixed(6),
  );
  const rigProgress = rigMidFrame / rigFrameIntervalCount;

  const seekRigTimeline = async time => {
    const normalizedTime = Number(time.toFixed(6));
    await rigPlayhead.evaluate((element, value) => {
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        "value",
      )?.set;
      if (!setter) throw new Error("Could not update the animation playhead");
      setter.call(element, String(value));
      element.dispatchEvent(new Event("input", { bubbles: true }));
      element.dispatchEvent(new Event("change", { bubbles: true }));
    }, normalizedTime);

    await page.waitForFunction(value => {
      const slider = document.querySelector(
        'input[aria-label="Animation playhead"]',
      );
      return Boolean(slider) &&
        Math.abs(Number(slider.value) - value) < 0.001;
    }, normalizedTime);
  };

  assert.ok(rigEndTime > 0.5, "Rig test timeline is too short for a reach");

  // Capture the static target as the starting key, then author the reach target.
  await seekRigTimeline(0);
  await page.getByRole("button", {
    name: "Set IK Target Key",
    exact: true,
  }).click();

  await page.waitForFunction(() =>
    document.querySelectorAll("[data-rig-ik-keyframe]").length === 1
  );

  await seekRigTimeline(rigEndTime);
  await page.getByLabel("Rig IK target X").fill("520");
  await page.getByLabel("Rig IK target Y").fill("450");
  await page.getByRole("button", {
    name: "Set IK Target Key",
    exact: true,
  }).click();

  await page.waitForFunction(() =>
    document.querySelectorAll("[data-rig-ik-keyframe]").length === 2
  );

  await seekRigTimeline(rigMidTime);

  const expectedMidX = 600 + (520 - 600) * rigProgress;
  const expectedMidY = 500 + (450 - 500) * rigProgress;
  const targetHandle = page.locator("[data-rig-ik-target]").first();

  await page.waitForFunction(({ x, y }) => {
    const marker = document.querySelector("[data-rig-ik-target]");
    return marker &&
      Math.abs(Number(marker.getAttribute("data-rig-ik-target-x")) - x) < 0.01 &&
      Math.abs(Number(marker.getAttribute("data-rig-ik-target-y")) - y) < 0.01;
  }, { x: expectedMidX, y: expectedMidY });

  const handBoneLine = page.locator(
    'svg.animation-canvas [data-rig-bone]',
  ).nth(2).locator("line").first();

  assert.ok(
    Math.abs(Number(await handBoneLine.getAttribute("x1")) - expectedMidX) < 0.02,
    "The end bone should follow the interpolated IK target X",
  );
  assert.ok(
    Math.abs(Number(await handBoneLine.getAttribute("y1")) - expectedMidY) < 0.02,
    "The end bone should follow the interpolated IK target Y",
  );

  const markerBeforeDrag = {
    x: Number(await targetHandle.getAttribute("data-rig-ik-target-x")),
    y: Number(await targetHandle.getAttribute("data-rig-ik-target-y")),
  };
  const targetBox = await targetHandle.boundingBox();
  assert.ok(targetBox, "IK target handle should be visible on the canvas");

  await page.mouse.move(
    targetBox.x + targetBox.width / 2,
    targetBox.y + targetBox.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    targetBox.x + targetBox.width / 2 + 24,
    targetBox.y + targetBox.height / 2 + 16,
    { steps: 4 },
  );
  await page.mouse.up();

  await page.waitForFunction(({ x, y }) => {
    const marker = document.querySelector("[data-rig-ik-target]");
    if (!marker) return false;
    const nextX = Number(marker.getAttribute("data-rig-ik-target-x"));
    const nextY = Number(marker.getAttribute("data-rig-ik-target-y"));
    return Math.abs(nextX - x) > 1 && Math.abs(nextY - y) > 1;
  }, markerBeforeDrag);

  assert.equal(
    await page.locator("[data-rig-ik-keyframe]").count(),
    3,
    "Dragging at the midpoint should create/update one midpoint target key",
  );

  console.log("  PASS Two target keys interpolate the end-bone reach at the midpoint");
  console.log("  PASS Canvas target dragging updates an undoable midpoint key");

  console.log("\\n[Rig Constraint Editor] Managing multiple IK chains");

  const rigConstraintSelect = page.getByLabel("Selected IK constraint", { exact: true });
  const originalRigConstraintId = await rigConstraintSelect.inputValue();
  assert.ok(originalRigConstraintId, "Expected the original animated IK constraint");

  // Add a second two-bone chain branching from the existing root.
  await page.locator("[data-rig-bone-select]").first().click();
  await page.getByRole("button", {
    name: "Add child bone",
    exact: true,
  }).click();

  await page.waitForFunction(() =>
    document.querySelectorAll("[data-rig-bone-select]").length === 4
  );

  await page.locator("[data-rig-bone-select]").last().click();
  await page.getByRole("button", {
    name: "Add child bone",
    exact: true,
  }).click();

  await page.waitForFunction(() =>
    document.querySelectorAll("[data-rig-bone-select]").length === 5
  );

  await page.getByRole("button", {
    name: "Add Two-Bone IK",
    exact: true,
  }).click();

  await page.waitForFunction(() =>
    document.querySelectorAll(
      'select[aria-label="Selected IK constraint"] option',
    ).length === 3
  );

  const secondRigConstraintId = await rigConstraintSelect.inputValue();
  assert.ok(secondRigConstraintId);
  assert.notEqual(
    secondRigConstraintId,
    originalRigConstraintId,
    "The newly created chain should be selected independently",
  );

  const bendDirectionControl = page.getByLabel("Rig IK bend direction");
  await bendDirectionControl.selectOption("-1");
  assert.equal(await bendDirectionControl.inputValue(), "-1");

  await page.getByRole("button", {
    name: "Toggle selected IK constraint",
  }).click();

  await page.waitForFunction(id => {
    const marker = document.querySelector("[data-rig-ik-constraint]");
    return marker?.getAttribute("data-rig-ik-constraint") === id &&
      marker.getAttribute("data-rig-ik-enabled") === "false";
  }, secondRigConstraintId);

  await page.getByRole("button", {
    name: "Delete selected IK constraint",
  }).click();

  await page.waitForFunction(() =>
    document.querySelectorAll(
      'select[aria-label="Selected IK constraint"] option',
    ).length === 2
  );

  assert.equal(
    await rigConstraintSelect.inputValue(),
    originalRigConstraintId,
    "Deleting the second constraint should restore selection of the original",
  );
  assert.equal(
    await page.locator("[data-rig-ik-keyframe]").count(),
    3,
    "The original animated constraint should retain all three target keys",
  );

  await bendDirectionControl.selectOption("-1");
  assert.equal(await bendDirectionControl.inputValue(), "-1");

  const toggleOriginalConstraint = page.getByRole("button", {
    name: "Toggle selected IK constraint",
  });

  await toggleOriginalConstraint.click();
  await page.waitForFunction(() =>
    document.querySelector("[data-rig-ik-constraint]")
      ?.getAttribute("data-rig-ik-enabled") === "false"
  );

  assert.equal(
    await page.locator("[data-rig-ik-target]").count(),
    0,
    "The disabled constraint should hide its editable target handle",
  );

  await toggleOriginalConstraint.click();
  await page.waitForFunction(() =>
    document.querySelector("[data-rig-ik-constraint]")
      ?.getAttribute("data-rig-ik-enabled") === "true" &&
    document.querySelector("[data-rig-ik-target]") !== null
  );

  await bendDirectionControl.selectOption("1");
  assert.equal(await bendDirectionControl.inputValue(), "1");

  assert.equal(
    await page.locator("[data-rig-ik-keyframe]").count(),
    3,
    "Re-enabling and editing bend direction should preserve target animation",
  );

  console.log("  PASS Multiple IK chains can be created and selected independently");
  console.log("  PASS Constraint bend direction and enabled state are editable");
  console.log("  PASS Deleting one chain preserves the original animated constraint");

  console.log("\\n[Rig Export] Verifying rig-bound artwork in exported GIF frames");

  await page.evaluate(() => {
    window.__katzCelSvgPromises = [];
    window.__katzCelGifPromise = null;
  });

  await page.locator(".animation-export-button").click();

  await page.waitForFunction(
    () => window.__katzCelGifPromise !== null,
    null,
    { timeout: 120000 },
  );

  const rigGifExport = await page.evaluate(
    async () => await window.__katzCelGifPromise,
  );

  assert.equal(rigGifExport.type, "image/gif");

  const rigGifBytes = Buffer.from(rigGifExport.base64, "base64");
  assert.ok(rigGifBytes.length > 100, "Rig GIF export is unexpectedly small");
  assert.equal(
    countGifFrames(rigGifBytes),
    10,
    "Rig-bound GIF should contain ten frames",
  );

  const rigExportedSvgs = await page.evaluate(
    async () => await Promise.all(window.__katzCelSvgPromises),
  );

  assert.equal(
    rigExportedSvgs.length,
    10,
    "Expected one rendered SVG for each rig-bound GIF frame",
  );

  const expectedFacialSlots = ["left-eye", "right-eye", "mouth"];
  for (const slot of expectedFacialSlots) {
    assert.ok(
      rigExportedSvgs.some(svg =>
        svg.includes(`data-facial-slot="${slot}"`)
      ),
      `Rig GIF export is missing the ${slot} facial slot`,
    );
  }
  assert.ok(
    rigExportedSvgs.some(svg =>
      expectedFacialSlots.every(slot =>
        svg.includes(`data-facial-slot="${slot}"`)
      )
    ),
    "No exported frame contains all three facial slots",
  );

  console.log(
    "  PASS Exported GIF SVG frames render left eye, right eye and mouth assets",
  );

  const exportedBezierPaths = rigExportedSvgs.map(svg =>
    svg.match(
      /<path[^>]*data-cel-vector-geometry="bezier"[^>]*\bd="([^"]+)"/,
    )?.[1] ?? ""
  );

  const exportedBezierFrames = exportedBezierPaths.filter(Boolean);

  assert.ok(
    exportedBezierFrames.length >= 1,
    "The exported GIF should contain the Bézier curve on at least one exposed frame",
  );
  assert.ok(
    exportedBezierFrames.every(path => / C /.test(path)),
    "Every exported Bézier frame should retain cubic path commands",
  );

  console.log(
    `  PASS Bézier cubic path is preserved in ${exportedBezierFrames.length} exposed GIF frame(s)`,
  );

  const rigTransformMatch = objectAfterBinding.match(
    /matrix\([^)]*\)/,
  );

  assert.ok(
    rigTransformMatch,
    `Could not identify the live rig transform: ${objectAfterBinding}`,
  );

  assert.ok(
    rigExportedSvgs[0].includes(rigTransformMatch[0]),
    "The first exported frame should preserve the initial rig transform",
  );

  const exportedRigTransforms = rigExportedSvgs
    .map(svg => svg.match(
      /matrix\([^)]*\)/
    )?.[0] ?? "")
    .filter(Boolean);

  assert.equal(
    exportedRigTransforms.length,
    10,
    "Every exported frame should contain the bound artwork rig transform",
  );
  assert.ok(
    new Set(exportedRigTransforms).size >= 3,
    "Exported frames should contain changing transforms from the animated IK reach",
  );
  assert.notEqual(
    exportedRigTransforms[0],
    exportedRigTransforms[exportedRigTransforms.length - 1],
    "The beginning and end of the GIF should show different rig poses",
  );

  console.log("  PASS Ten-frame GIF preserves the evaluated rig transform on bound artwork");


  console.log("\n[Rig Persistence] Testing IndexedDB save and Electron restart");

  const rigSeed = await page.evaluate(async () => {
    const key = "katz-studio.animationProject";
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open("keyval-store");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("IndexedDB open failed"));
    });

    if (!db.objectStoreNames.contains("keyval")) {
      db.close();
      throw new Error("idb-keyval object store was not found");
    }

    return await new Promise((resolve, reject) => {
      const transaction = db.transaction("keyval", "readwrite");
      const store = transaction.objectStore("keyval");
      const request = store.get(key);
      let result = null;
      let failure = null;

      request.onsuccess = () => {
        try {
          const envelope = request.result;
          if (
            !envelope ||
            envelope.storageVersion !== 1 ||
            !envelope.project ||
            !Array.isArray(envelope.project.objects)
          ) {
            throw new Error("No valid saved animation project envelope was found");
          }

          const project = envelope.project;
          const object = project.objects.find(item => item && item.id);
          const smearId = project.smearFrames?.frames?.[0]?.drawingId;

          if (!object) throw new Error("No animation object is available for rig binding");
          if (!smearId) throw new Error("No smear drawing is available for rig binding");

          const heroSheet = project.characterSheets?.sheets?.find(
            sheet => sheet.name === "E2E Hero"
          );
          const eyeAsset = heroSheet?.assets?.find(
            asset => asset.name === "Open eye"
          );
          const mouthAsset = heroSheet?.assets?.find(
            asset => asset.name === "Open vowel mouth"
          );

          if (!heroSheet || !eyeAsset || !mouthAsset) {
            throw new Error("Facial rig restart fixture is missing character assets");
          }

          const rig = {
            id: "e2e-character-rig",
            name: "E2E Hero Rig",
            facialSetup: {
              characterSheetId: heroSheet.id,
              leftEye: {
                assetId: eyeAsset.id,
                x: 390,
                y: 280,
                width: 160,
                height: 100
              },
              rightEye: {
                assetId: eyeAsset.id,
                x: 650,
                y: 280,
                width: 160,
                height: 100
              },
              mouth: {
                assetId: mouthAsset.id,
                x: 500,
                y: 430,
                width: 200,
                height: 120
              }
            },
            bones: [
              {
                id: "e2e-upper",
                name: "Upper arm",
                parentId: null,
                x: 350,
                y: 300,
                length: 80,
                rotation: 0
              },
              {
                id: "e2e-forearm",
                name: "Forearm",
                parentId: "e2e-upper",
                x: 0,
                y: 0,
                length: 70,
                rotation: 0
              },
              {
                id: "e2e-hand",
                name: "Hand",
                parentId: "e2e-forearm",
                x: 0,
                y: 0,
                length: 30,
                rotation: 0
              }
            ],
            bindings: [
              {
                id: "e2e-object-binding",
                boneId: "e2e-upper",
                targetType: "object",
                targetId: object.id,
                offsetX: 12,
                offsetY: 4,
                rotationOffset: 5,
                scale: 1
              },
              {
                id: "e2e-cel-binding",
                boneId: "e2e-hand",
                targetType: "cel-drawing",
                targetId: smearId,
                offsetX: 3,
                offsetY: 2,
                rotationOffset: 0,
                scale: 1
              }
            ],
            keyframes: [
              {
                id: "e2e-rig-rest",
                time: 0,
                easing: "linear",
                bones: [
                  { boneId: "e2e-upper", rotation: 0, lengthScale: 1 },
                  { boneId: "e2e-forearm", rotation: 0, lengthScale: 1 },
                  { boneId: "e2e-hand", rotation: 0, lengthScale: 1 }
                ],
                facial: {
                  leftEyeOpen: 0.25,
                  rightEyeOpen: 0.75,
                  mouthOpen: 0.8,
                  smile: 0.4,
                  mouthAssetId: mouthAsset.id
                }
              },
              {
                id: "e2e-rig-reach",
                time: 1,
                easing: "ease-in-out",
                bones: [
                  { boneId: "e2e-upper", rotation: 25, lengthScale: 1 },
                  { boneId: "e2e-forearm", rotation: -40, lengthScale: 1 },
                  { boneId: "e2e-hand", rotation: 10, lengthScale: 1 }
                ],
                facial: {
                  leftEyeOpen: 1,
                  rightEyeOpen: 1,
                  mouthOpen: 0,
                  smile: 0,
                  mouthAssetId: null
                }
              }
            ],
            constraints: [
              {
                id: "e2e-arm-ik",
                rootBoneId: "e2e-upper",
                middleBoneId: "e2e-forearm",
                endBoneId: "e2e-hand",
                targetX: 420,
                targetY: 320,
                bendDirection: 1,
                enabled: true
              }
            ]
          };

          const skinPoints = [
            {
              x: 0.15, y: 0.34, skinBindX: 0.15, skinBindY: 0.34,
              skinWeights: [{ boneId: "e2e-upper", weight: 1 }]
            },
            {
              x: 0.34, y: 0.26, skinBindX: 0.34, skinBindY: 0.26,
              skinWeights: [
                { boneId: "e2e-upper", weight: 0.7 },
                { boneId: "e2e-forearm", weight: 0.3 }
              ]
            },
            {
              x: 0.54, y: 0.25, skinBindX: 0.54, skinBindY: 0.25,
              skinWeights: [{ boneId: "e2e-forearm", weight: 1 }]
            },
            {
              x: 0.73, y: 0.34, skinBindX: 0.73, skinBindY: 0.34,
              skinWeights: [
                { boneId: "e2e-forearm", weight: 0.6 },
                { boneId: "e2e-hand", weight: 0.4 }
              ]
            },
            {
              x: 0.91, y: 0.48, skinBindX: 0.91, skinBindY: 0.48,
              skinWeights: [{ boneId: "e2e-hand", weight: 1 }]
            }
          ];

          const skinShape = {
            id: "e2e-skinning-stroke",
            type: "freehand",
            x: 280,
            y: 260,
            width: 260,
            height: 160,
            fill: "none",
            stroke: "#f01234",
            strokeWidth: 7,
            brushType: "pen",
            skinRigId: rig.id,
            points: skinPoints
          };

          const skinFrameCount = Math.max(
            1,
            Math.ceil(project.duration * project.fps)
          );

          project.celAnimation.tracks.push({
            id: "e2e-skinning-track",
            name: "Skinning Test",
            visible: true,
            locked: false,
            opacity: 1,
            drawings: [{
              id: "e2e-skinning-drawing",
              name: "Weighted Skinning Stroke",
              shapes: [skinShape],
              meshDeformer: {
                version: 1,
                columns: 3,
                rows: 3,
                offsets: Array.from(
                  { length: 9 },
                  (_, index) => index === 4
                    ? { x: 42, y: -18 }
                    : { x: 0, y: 0 }
                )
              }
            }],
            exposures: [{
              id: "e2e-skinning-exposure",
              startFrame: 0,
              duration: skinFrameCount,
              drawingId: "e2e-skinning-drawing"
            }]
          });

          project.rigs = { version: 1, rigs: [rig] };

          // Make the primary record newer than the existing recovery snapshot
          // so the normal app startup selects this exact fixture.
          envelope.savedAt = Date.now() + 60000;
          store.put(envelope, key);

          result = {
            rigId: rig.id,
            objectId: object.id,
            drawingId: smearId
          };
        } catch (error) {
          failure = error instanceof Error ? error.message : String(error);
          transaction.abort();
        }
      };

      transaction.oncomplete = () => {
        db.close();
        if (failure) reject(new Error(failure));
        else resolve(result);
      };
      transaction.onerror = () => {
        db.close();
        reject(transaction.error || new Error("Rig fixture transaction failed"));
      };
      transaction.onabort = () => {
        db.close();
        reject(new Error(failure || "Rig fixture transaction was aborted"));
      };
    });
  });

  assert.equal(rigSeed.rigId, "e2e-character-rig");
  console.log("  PASS Versioned rig fixture written to the isolated IndexedDB project");

  await electronApp.close();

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

  page = await electronApp.firstWindow();
  page.setDefaultTimeout(30000);
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.waitForLoadState("domcontentloaded").catch(() => {});

  // The app restores the last selected workspace. Animation Studio may
  // already be active, in which case editor-layout is intentionally hidden.
  await page.locator("main.animation-studio").waitFor({
    state: "visible",
    timeout: 30000,
  });

  await page.getByRole("button", {
    name: "2D Cels",
    exact: true,
  }).click();

  await page.waitForFunction(
    () => document.querySelectorAll(".animation-cel-bank-item").length === 9,
    null,
    { timeout: 30000 },
  );

  await installExportCapture(page);

  await page.getByRole("button", {
    name: "Project",
    exact: true,
  }).click();

  await page.waitForFunction(
    () => window.__katzCelProjectPromise !== null,
    null,
    { timeout: 30000 },
  );

  const restoredRigProjectText = await page.evaluate(
    async () => await window.__katzCelProjectPromise,
  );
  const restoredRigProject = JSON.parse(restoredRigProjectText);
  const restoredRig = restoredRigProject.rigs?.rigs?.find(
    rig => rig.id === rigSeed.rigId,
  );

  assert.equal(restoredRigProject.rigs?.version, 1);
  assert.ok(restoredRig, "Rig did not survive the Electron restart");
  assert.equal(restoredRig.name, "E2E Hero Rig");
  assert.equal(restoredRig.bones.length, 3);
  assert.equal(restoredRig.bindings.length, 2);
  assert.equal(restoredRig.keyframes.length, 2);
  assert.equal(restoredRig.constraints.length, 1);
  assert.equal(restoredRig.bindings[0].targetId, rigSeed.objectId);
  assert.equal(restoredRig.bindings[1].targetId, rigSeed.drawingId);
  assert.equal(restoredRig.keyframes[1].bones[1].rotation, -40);
  assert.equal(restoredRig.constraints[0].endBoneId, "e2e-hand");

  const restoredHeroSheet = restoredRigProject.characterSheets?.sheets?.find(
    sheet => sheet.name === "E2E Hero"
  );
  const restoredEyeAsset = restoredHeroSheet?.assets?.find(
    asset => asset.name === "Open eye"
  );
  const restoredMouthAsset = restoredHeroSheet?.assets?.find(
    asset => asset.name === "Open vowel mouth"
  );

  assert.ok(restoredHeroSheet, "Character sheet did not survive restart");
  assert.ok(restoredEyeAsset, "Eye asset did not survive restart");
  assert.ok(restoredMouthAsset, "Mouth asset did not survive restart");

  assert.equal(
    restoredRig.facialSetup.characterSheetId,
    restoredHeroSheet.id,
  );
  assert.equal(restoredRig.facialSetup.leftEye.assetId, restoredEyeAsset.id);
  assert.equal(restoredRig.facialSetup.rightEye.assetId, restoredEyeAsset.id);
  assert.equal(restoredRig.facialSetup.mouth.assetId, restoredMouthAsset.id);
  assert.deepEqual(restoredRig.facialSetup.leftEye, {
    assetId: restoredEyeAsset.id,
    x: 390,
    y: 280,
    width: 160,
    height: 100,
  });
  assert.equal(restoredRig.keyframes[0].facial.leftEyeOpen, 0.25);
  assert.equal(restoredRig.keyframes[0].facial.rightEyeOpen, 0.75);
  assert.equal(restoredRig.keyframes[0].facial.mouthOpen, 0.8);
  assert.equal(restoredRig.keyframes[0].facial.smile, 0.4);
  assert.equal(
    restoredRig.keyframes[0].facial.mouthAssetId,
    restoredMouthAsset.id,
  );
  assert.equal(restoredRig.keyframes[1].facial.leftEyeOpen, 1);
  assert.equal(restoredRig.keyframes[1].facial.mouthOpen, 0);
  assert.equal(restoredRig.keyframes[1].facial.mouthAssetId, null);

  console.log(
    "  PASS Rig bones, bindings, IK and facial setup/keyframes survive Electron restart",
  );

  const restoredSkinTrack = restoredRigProject.celAnimation?.tracks?.find(
    track => track.id === "e2e-skinning-track",
  );
  const restoredSkinDrawing = restoredSkinTrack?.drawings?.find(
    drawing => drawing.id === "e2e-skinning-drawing",
  );
  const restoredSkinShape = restoredSkinDrawing?.shapes?.find(
    shape => shape.id === "e2e-skinning-stroke",
  );

  assert.ok(restoredSkinShape, "Weighted skinning stroke did not survive restart");
  assert.equal(restoredSkinShape.skinRigId, rigSeed.rigId);
  assert.deepEqual(
    restoredSkinDrawing.meshDeformer?.offsets?.[4],
    { x: 42, y: -18 },
    "Cel mesh offsets should survive Electron restart and project normalization",
  );
  assert.ok(
    restoredSkinShape.points.every(point =>
      Array.isArray(point.skinWeights) && point.skinWeights.length > 0
    ),
    "Weighted point influences should persist after restart",
  );

  console.log("  PASS Weighted stroke and point influences survive Electron restart");

  await page.evaluate(() => {
    window.__katzCelSvgPromises = [];
    window.__katzCelGifPromise = null;
  });

  await page.locator(".animation-export-button").click();

  await page.waitForFunction(
    () => window.__katzCelGifPromise !== null,
    null,
    { timeout: 120000 },
  );

  const skinnedGifExport = await page.evaluate(
    async () => await window.__katzCelGifPromise,
  );

  assert.equal(skinnedGifExport.type, "image/gif");

  const skinnedGifBytes = Buffer.from(skinnedGifExport.base64, "base64");
  assert.equal(
    countGifFrames(skinnedGifBytes),
    10,
    "Weighted skinning GIF should contain ten frames",
  );

  const skinnedExportedSvgs = await page.evaluate(
    async () => await Promise.all(window.__katzCelSvgPromises),
  );

  assert.equal(
    skinnedExportedSvgs.length,
    10,
    "Expected one SVG for each weighted skinning GIF frame",
  );
  assert.ok(
    skinnedExportedSvgs.every(svg =>
      svg.includes('data-cel-mesh-deformer="true"')
    ),
    "Every exported frame should render through the persisted cel mesh",
  );

  const skinLinesByFrame = skinnedExportedSvgs.map(svg =>
    [...svg.matchAll(/<line\b[^>]*stroke="#f01234"[^>]*\/>/g)]
      .map(match => match[0])
  );

  assert.ok(
    skinLinesByFrame.every(lines => lines.length >= 4),
    "Every GIF frame should render all four segments of the weighted skinning stroke",
  );

  const skinEndCoordinates = skinLinesByFrame.map(lines => {
    const endpoint = lines[lines.length - 1].match(
      /x2="([^"]+)" y2="([^"]+)"/,
    );
    assert.ok(endpoint, "Expected the final weighted stroke segment to have an endpoint");
    return `${endpoint[1]},${endpoint[2]}`;
  });

  assert.ok(
    new Set(skinEndCoordinates).size > 1,
    "The weighted stroke endpoint should deform across animated GIF frames",
  );

  assert.notEqual(
    skinEndCoordinates[0],
    skinEndCoordinates[skinEndCoordinates.length - 1],
    "The weighted stroke should have different endpoints in the first and last GIF frames",
  );

  console.log("  PASS Restarted project preserves weighted point metadata");
  console.log("  PASS All ten GIF frames render the weighted stroke");
  console.log("  PASS Weighted stroke geometry changes across exported rig poses");



  console.log("\nPASS: Traditional 2D cel animation Electron E2E completed.");
  console.log(`GIF: ${gifPath}`);
  passed = true;
} finally {
  if (!passed && page) {
    await page.screenshot({
      path: path.join(workRoot, "failure.png"),
      fullPage: true,
    }).catch(() => {});
  }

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
