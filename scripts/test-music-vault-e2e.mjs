import assert from "node:assert/strict";
import { createRequire } from "node:module";
import {
  mkdtemp,
  mkdir,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { _electron as electron } from "playwright";

const require = createRequire(import.meta.url);
const electronBinary = require("electron");
const projectRoot = process.cwd();

const temporaryRoot = await mkdtemp(
  path.join(os.tmpdir(), "katz-studio-vault-e2e-"),
);
const vaultDirectory = path.join(temporaryRoot, "vault");
const projectExport = path.join(temporaryRoot, "encrypted-project.json");
const passphrase = "E2E-only-test-passphrase-2026!";

await mkdir(path.join(vaultDirectory, "user-data"), { recursive: true });

let app = null;
let page = null;
const pageErrors = [];
let e2eCompleted = false;
let cspChecked = false;

function log(message) {
  console.log(`E2E PASS: ${message}`);
}

async function launchApp() {
  const instance = await electron.launch({
    executablePath: electronBinary,
    args: [projectRoot, "--no-sandbox"],
    env: {
      ...process.env,
      KATZ_STUDIO_VAULT_E2E: "1",
      KATZ_STUDIO_VAULT_E2E_DIR: vaultDirectory,
    },
    timeout: 120000,
  });

  const window = await instance.firstWindow();
  window.setDefaultTimeout(30000);
  window.on("pageerror", error => pageErrors.push(error.message));
  await window.waitForLoadState("domcontentloaded");

  if (!cspChecked) {
    const documentResponse = await fetch(window.url());
    assert.equal(documentResponse.status, 200);

    const csp = documentResponse.headers.get("content-security-policy");
    assert.ok(csp, "Desktop HTML response is missing its CSP header.");

    const directives = csp.split(";").map(value => value.trim());
    for (const required of [
      "default-src 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "script-src 'self' 'wasm-unsafe-eval'",
      "connect-src 'self' blob: https: wss: ws:",
    ]) {
      assert.ok(
        directives.includes(required),
        `Desktop CSP is missing: ${required}`,
      );
    }

    cspChecked = true;
    log("desktop HTML response serves the required Content Security Policy");
  }

  return { app: instance, page: window };
}

async function openMusicStudio(window) {
  const musicButton = window
    .locator("button.workspace-mode-button")
    .filter({ hasText: /music/i })
    .first();

  await musicButton.waitFor({ state: "visible" });
  await musicButton.click();
  await window.locator(".music-studio").waitFor({ state: "visible" });
}

async function unlockVault(window) {
  await window.locator(".music-vault-card").waitFor();

  const passwordInput = window.locator(
    '.music-vault-card input[type="password"]',
  ).first();

  await passwordInput.fill(passphrase);
  await window.getByRole("button", { name: "Unlock vault" }).click();

  await window.locator(".music-vault-gate").waitFor({
    state: "detached",
    timeout: 60000,
  });

  await window.locator(
    'input[aria-label="Tempo in beats per minute"]',
  ).waitFor();

  log("vault unlocked");
}

async function readEncryptedAutosave(window) {
  return window.evaluate(async () => {
    const raw = localStorage.getItem("katz-studio.music-project.v1");
    if (!raw) throw new Error("Missing primary project autosave.");

    const envelope = JSON.parse(raw);
    if (envelope.format !== "katz-studio-encrypted-project") {
      throw new Error("Primary autosave is not encrypted.");
    }

    const plaintext = await window.katzMusicVault.decryptText(raw);
    return {
      format: envelope.format,
      project: JSON.parse(plaintext),
    };
  });
}

async function waitForSavedProject(window, expectedBpm) {
  await window.waitForFunction(
    () => {
      try {
        const raw = localStorage.getItem("katz-studio.music-project.v1");
        return raw &&
          JSON.parse(raw).format === "katz-studio-encrypted-project";
      } catch {
        return false;
      }
    },
    null,
    { timeout: 60000 },
  );

  const saved = await readEncryptedAutosave(window);
  assert.equal(saved.project.bpm, expectedBpm);
  return saved;
}

try {
  console.log("Starting isolated Electron Music Studio vault test...");

  // FIRST LAUNCH: create a new vault.
  ({ app, page } = await launchApp());
  await openMusicStudio(page);

  await page.locator(".music-vault-card").waitFor();

  assert.match(
    await page.locator(".music-vault-card h1").innerText(),
    /Create your Music Studio vault/i,
  );

  const passwordInputs = page.locator(
    '.music-vault-card input[type="password"]',
  );

  await passwordInputs.nth(0).fill(passphrase);
  await passwordInputs.nth(1).fill(passphrase);

  await page.getByRole("button", {
    name: "Create encrypted vault",
  }).click();

  await page.locator(".music-vault-gate").waitFor({
    state: "detached",
    timeout: 60000,
  });

  log("new ML-KEM-1024 vault created");

  // CHANGE PROJECT THROUGH THE REAL UI.
  const tempo = page.locator(
    'input[aria-label="Tempo in beats per minute"]',
  );

  await tempo.fill("137");
  await tempo.press("Tab");

  const saved = await waitForSavedProject(page, 137);
  assert.equal(saved.format, "katz-studio-encrypted-project");
  log("autosave is encrypted and decrypts to the expected project");

  // EXPORT AN ENCRYPTED PROJECT FILE.
  // Capture the real Blob URL before the temporary URL is revoked.
  await page.evaluate(() => {
    window.__katzVaultE2EDownload = null;

    const originalClick = HTMLAnchorElement.prototype.click;

    HTMLAnchorElement.prototype.click = function () {
      if (this.hasAttribute("download") && this.href.startsWith("blob:")) {
        const filename = this.download;
        const blobUrl = this.href;

        window.__katzVaultE2EDownload = fetch(blobUrl).then(async response => {
          if (!response.ok) {
            throw new Error("Could not read exported project Blob.");
          }
          return {
            filename,
            text: await response.text(),
          };
        });

        return;
      }

      return originalClick.call(this);
    };
  });

  await page.getByRole("button", {
    name: "Save Project",
    exact: true,
  }).click();

  await page.waitForFunction(
    () => window.__katzVaultE2EDownload !== null,
    null,
    { timeout: 30000 },
  );

  const capturedExport = await page.evaluate(
    async () => await window.__katzVaultE2EDownload,
  );

  assert.equal(
    capturedExport.filename,
    "katz-studio-project.encrypted.json",
  );

  await writeFile(projectExport, capturedExport.text, "utf8");

  const exportedProject = JSON.parse(
    await readFile(projectExport, "utf8"),
  );

  assert.equal(
    exportedProject.format,
    "katz-studio-encrypted-project",
  );

  log("encrypted project export verified");

  // BACK UP THE VAULT.
  await page.getByRole("button", {
    name: "Backup Vault",
    exact: true,
  }).click();

  const backupPath = path.join(
    vaultDirectory,
    "music-vault-backup.json",
  );

  await stat(backupPath);
  const backup = await readFile(backupPath, "utf8");

  assert.equal(backup.includes(passphrase), false);
  assert.equal(backup.includes("137"), false);

  log("encrypted portable vault backup created");

  // LOCK AND CLOSE THE FIRST ELECTRON INSTANCE.
  await page.getByRole("button", {
    name: "Lock Vault",
    exact: true,
  }).click();

  await page.locator(".music-vault-card").waitFor();
  assert.match(
    await page.locator(".music-vault-card h1").innerText(),
    /Unlock Music Studio/i,
  );

  await app.close();
  app = null;

  log("vault locked and Electron closed");

  // SECOND LAUNCH: the vault must remain locked.
  ({ app, page } = await launchApp());
  await openMusicStudio(page);

  await page.locator(".music-vault-card").waitFor();

  assert.match(
    await page.locator(".music-vault-card h1").innerText(),
    /Unlock Music Studio/i,
  );

  log("restart correctly returns to the locked screen");

  // Preserve the exact encrypted save before unlocking can modify it.
  const beforeUnlock = await page.evaluate(() => {
    const raw = localStorage.getItem("katz-studio.music-project.v1");
    const envelope = raw ? JSON.parse(raw) : null;

    window.__katzVaultPreUnlockRaw = raw;

    return {
      present: Boolean(raw),
      format: envelope?.format ?? null,
      version: envelope?.version ?? null,
      savedAt: localStorage.getItem("katz-studio.music-project.saved-at.v1"),
      session: localStorage.getItem("katz-studio.music-project.session.v1"),
    };
  });

  console.log("E2E BEFORE UNLOCK:", beforeUnlock);

  // UNLOCK AND VERIFY THE SAVED PROJECT.
  await unlockVault(page);

  const originalPayload = await page.evaluate(async () => {
    const raw = window.__katzVaultPreUnlockRaw;
    if (!raw) return null;

    const plaintext = await window.katzMusicVault.decryptText(raw);
    const parsed = JSON.parse(plaintext);

    return {
      bpm: parsed.bpm,
      format: parsed.format ?? null,
    };
  });

  console.log("E2E ORIGINAL ENCRYPTED SAVE:", originalPayload);

  const restored = await page.locator(
    'input[aria-label="Tempo in beats per minute"]',
  ).inputValue();

  const persistedAfterRestart = await readEncryptedAutosave(page);

  console.log("E2E DIAGNOSTICS:", {
    displayedTempo: restored,
    decryptedSavedTempo: persistedAfterRestart.project.bpm,
    encryptedFormat: persistedAfterRestart.format,
    localStorageSavedAt: await page.evaluate(
      () => localStorage.getItem("katz-studio.music-project.saved-at.v1")
    ),
  });

  assert.equal(restored, "137");

  await waitForSavedProject(page, 137);
  log("project survived restart and unlock");

  // IMPORT THE ENCRYPTED PROJECT FILE.
  const projectInput = page.locator(
    'input[accept=".json,application/json"]',
  );

  await projectInput.setInputFiles(projectExport);

  await page.waitForFunction(
    () => document.querySelector(
      'input[aria-label="Tempo in beats per minute"]',
    )?.value === "137",
    null,
    { timeout: 30000 },
  );

  log("encrypted project import verified");

  // RESTORE THE BACKUP THROUGH THE ACTUAL VAULT UI.
  await page.getByRole("button", {
    name: "Restore Backup",
    exact: true,
  }).click();

  await page.locator(".music-vault-card").waitFor({
    timeout: 30000,
  });

  assert.match(
    await page.locator(".music-vault-card h1").innerText(),
    /Unlock Music Studio/i,
  );

  log("vault backup restored and returned to locked state");

  // Unlock the restored vault and verify existing project data again.
  await unlockVault(page);

  const finalTempo = await page.locator(
    'input[aria-label="Tempo in beats per minute"]',
  ).inputValue();

  assert.equal(finalTempo, "137");
  await waitForSavedProject(page, 137);

  log("restored vault successfully decrypts the saved project");

  if (pageErrors.length) {
    throw new Error(`Renderer errors: ${pageErrors.join("; ")}`);
  }

  e2eCompleted = true;
  console.log("\nALL ELECTRON VAULT E2E TESTS PASSED");
} catch (error) {
  console.error("\nELECTRON VAULT E2E TEST FAILED");
  console.error(error);
  process.exitCode = 1;
} finally {
  if (app) {
    await app.close().catch(() => {});
  }

  if (e2eCompleted) {
    await rm(temporaryRoot, { recursive: true, force: true });
    console.log("Temporary E2E profile cleaned up.");
  } else {
    console.error("FAILED TEST PROFILE PRESERVED:", temporaryRoot);
  }
}
