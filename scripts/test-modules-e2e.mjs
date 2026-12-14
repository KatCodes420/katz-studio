import assert from "node:assert/strict";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { createRequire } from "node:module";
import { _electron } from "playwright";
import { unzipSync } from "fflate";
import { inspectStudioModuleBackup } from "../electron/studio-module-backup.mjs";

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
  throw new Error("Animation entry is missing from the current Vite manifest.");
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

  const packageManifest = JSON.parse(
    new TextDecoder().decode(manifestBytes),
  );

  if (
    packageManifest.moduleId === "animating" &&
    packageManifest.requiredAppVersion === packageJson.version &&
    packageManifest.entry === animationEntry
  ) {
    animationPackagePath = path.join(modulePackageDirectory, filename);
    break;
  }
}

if (!animationPackagePath) {
  throw new Error(
    "A current-build Animation package is missing. Run npm run modules:package.",
  );
}

const workRoot = await fsp.mkdtemp(
  path.join(os.tmpdir(), "katz-modules-e2e-"),
);
const profileDir = path.join(workRoot, "profile");
const moduleSettingsKey = "katz-studio.modules.v1";

let electronApp = null;
const pageErrors = [];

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

const testPort = await getFreePort();

async function launchStudio() {
  electronApp = await _electron.launch({
    executablePath: electronBinary,
    args: [projectRoot, "--no-sandbox"],
    env: {
      ...process.env,
      KATZ_API_PORT: String(testPort),
      KATZ_STUDIO_VAULT_E2E: "1",
      KATZ_STUDIO_VAULT_E2E_DIR: profileDir,
      KATZ_STUDIO_MODULES_E2E: "1",
      KATZ_STUDIO_MODULES_E2E_PACKAGE: animationPackagePath,
      KATZ_STUDIO_MODULE_BACKUP_E2E: "1",
    },
    timeout: 120000,
  });

  const page = await electronApp.firstWindow();
  page.setDefaultTimeout(30000);
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.waitForLoadState("domcontentloaded").catch(() => {});

  return page;
}

async function openModuleManager(page) {
  const details = page.locator("details.module-manager-menu");
  const summary = details.locator(":scope > summary");
  if (!(await details.evaluate(element => element.open))) {
    await summary.click();
  }
}

function moduleRow(page, label) {
  return page.locator(".module-manager-item")
    .filter({ hasText: label });
}

async function setModuleEnabled(page, label, enabled) {
  await openModuleManager(page);
  const checkbox = moduleRow(page, label).locator('input[type="checkbox"]');

  if (enabled) {
    await checkbox.check();
  } else {
    await checkbox.uncheck();
  }

  await page.waitForTimeout(100);
}

async function waitForActiveWorkspace(page, name) {
  await page.waitForFunction(expected => {
    const active = document.querySelector(
      ".workspace-mode-button[aria-pressed='true']",
    );
    return active?.textContent?.trim() === expected;
  }, name);
}

async function assertWorkspaceHidden(page, name) {
  assert.equal(
    await page.getByRole("button", { name, exact: true }).count(),
    0,
    `${name} should not appear in workspace navigation`,
  );
}

async function verifySavedSettings(page, expected) {
  await page.waitForFunction(
    ({ key, expectedValue }) => {
      try {
        return JSON.stringify(JSON.parse(localStorage.getItem(key) || "null")) ===
          JSON.stringify(expectedValue);
      } catch {
        return false;
      }
    },
    { key: moduleSettingsKey, expectedValue: expected },
    { timeout: 15000 },
  );
}

console.log("KatZ Studio module manager Electron E2E");
console.log(`Isolated test profile: ${workRoot}`);

try {
  assert.ok(
    fs.existsSync(path.join(projectRoot, "dist", "index.html")),
    "Production renderer missing. Run npm run build first.",
  );

  console.log("\n[1/6] Opening a fresh isolated KatZ Studio profile");
  let page = await launchStudio();

  await page.locator("main.editor-layout").waitFor({
    state: "visible",
    timeout: 30000,
  });

  await page.waitForFunction(() =>
    document.querySelectorAll(".module-manager-item").length === 4,
  );

  // Wait until Electron has reported installed-package status and the
  // renderer has reconciled its saved preferences against that status.
  await openModuleManager(page);

  for (const moduleName of ["2D Animation", "Video", "Music"]) {
    const row = moduleRow(page, moduleName);

    await row.getByText(
      "Not installed — install its module package",
      { exact: true },
    ).waitFor({ timeout: 30000 });

    assert.equal(
      await row.locator("input").isChecked(),
      false,
      `${moduleName} must start disabled when its package is absent`,
    );
    assert.equal(
      await row.locator("input").isDisabled(),
      true,
      `${moduleName} must not be enableable before installation`,
    );
  }

  await verifySavedSettings(page, {
    drawing: true,
    animating: false,
    video: false,
    music: false,
  });

  assert.equal(
    await page.locator(".workspace-mode-button").count(),
    1,
    "A fresh desktop install should expose Drawing until optional packages are installed",
  );
  assert.equal(
    await page.locator(".workspace-mode-button[aria-pressed='true']")
      .textContent(),
    "Drawing",
  );

  console.log("  PASS Fresh desktop profile enables only the installed Drawing core");

  console.log("\n[Backup E2E] Creating a Drawing backup through the real Electron UI");

  const drawingProjectKey = "katz-studio:active-project:v1";
  const unrelatedMusicKey = "katz-studio.music-project.recovery.v1";

  // Seed the real idb-keyval database in this isolated test profile.
  await page.evaluate(async ({ drawingProjectKey, unrelatedMusicKey }) => {
    const request = indexedDB.open("keyval-store");

    const db = await new Promise((resolve, reject) => {
      request.onupgradeneeded = () => {
        const upgradeDb = request.result;
        if (!upgradeDb.objectStoreNames.contains("keyval")) {
          upgradeDb.createObjectStore("keyval");
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    const tx = db.transaction("keyval", "readwrite");
    const store = tx.objectStore("keyval");

    store.put(
      {
        version: 1,
        savedAt: Date.now(),
        shapes: [],
        e2eMarker: "drawing-backup-project-marker",
      },
      drawingProjectKey,
    );

    // This Music record must not leak into a Drawing backup.
    store.put(
      { e2eMarker: "unrelated-music-record" },
      unrelatedMusicKey,
    );

    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error ?? new Error("IndexedDB seed aborted."));
    });

    db.close();
  }, { drawingProjectKey, unrelatedMusicKey });

  await openModuleManager(page);

  const drawingBackupRow = page.locator(".module-manager-row")
    .filter({ hasText: "Drawing" });

  await drawingBackupRow.getByRole("button", {
    name: "Back up",
    exact: true,
  }).click();

  const backupStatus = page.getByText(/Verified backup created:/);
  await backupStatus.waitFor({ timeout: 30000 });

  const backupParent = path.join(profileDir, "module-backups");
  const backupDirectories = await fsp.readdir(
    backupParent,
    { withFileTypes: true },
  );

  const backupNames = backupDirectories
    .filter(entry =>
      entry.isDirectory() && entry.name.endsWith(".katzbackup")
    )
    .map(entry => entry.name);

  assert.equal(
    backupNames.length,
    1,
    "The isolated test should create exactly one Drawing backup.",
  );

  const backupDirectory = path.join(backupParent, backupNames[0]);
  const backupVerification = await inspectStudioModuleBackup(backupDirectory);

  assert.equal(backupVerification.ok, true);
  assert.equal(backupVerification.moduleId, "drawing");
  assert.ok(backupVerification.fileCount >= 2);

  const backupManifest = JSON.parse(
    await fsp.readFile(
      path.join(backupDirectory, "backup.json"),
      "utf8",
    ),
  );

  const indexedDbEntries = backupManifest.entries.filter(entry =>
    entry.path.startsWith("browser/indexeddb/"),
  );

  assert.ok(indexedDbEntries.length > 0, "The Drawing IndexedDB record must be backed up.");

  const indexedDbRecords = [];
  for (const entry of indexedDbEntries) {
    indexedDbRecords.push(JSON.parse(
      await fsp.readFile(
        path.join(backupDirectory, ...entry.path.split("/")),
        "utf8",
      ),
    ));
  }

  const indexedDbRecord = indexedDbRecords.find(
    record => record.key === drawingProjectKey,
  );

  assert.ok(indexedDbRecord, "The Drawing project key must be present.");
  assert.equal(indexedDbRecord.moduleId, "drawing");
  assert.equal(indexedDbRecord.value.$katzStudioBackup, "Object");
  assert.equal(
    indexedDbRecord.value.entries.find(pair => pair[0] === "e2eMarker")?.[1],
    "drawing-backup-project-marker",
  );

  assert.equal(
    indexedDbRecords.some(record => record.key === unrelatedMusicKey),
    false,
    "A Music storage record must not be copied into Drawing backup.",
  );

  const localStorageSnapshot = JSON.parse(
    await fsp.readFile(
      path.join(backupDirectory, "browser", "localStorage.json"),
      "utf8",
    ),
  );

  assert.equal(localStorageSnapshot.moduleId, "drawing");
  assert.deepEqual(
    localStorageSnapshot.entries,
    [],
    "Drawing backup should not capture unrelated app localStorage settings.",
  );

  // Confirm the live IndexedDB source record remains present after backup.
  const sourceStillExists = await page.evaluate(async key => {
    const request = indexedDB.open("keyval-store");
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    const tx = db.transaction("keyval", "readonly");
    const result = await new Promise((resolve, reject) => {
      const getRequest = tx.objectStore("keyval").get(key);
      getRequest.onsuccess = () => resolve(getRequest.result);
      getRequest.onerror = () => reject(getRequest.error);
    });

    db.close();
    return result?.e2eMarker === "drawing-backup-project-marker";
  }, drawingProjectKey);

  assert.equal(sourceStillExists, true);

  console.log("  PASS Drawing backup created from the Electron Module Manager UI");
  console.log("  PASS Native verifier checked every file and SHA-256 digest");
  console.log("  PASS Drawing IndexedDB project record was preserved");
  console.log("  PASS Unrelated Music data and global localStorage were excluded");



  console.log("\n[2/8] Installing an external Animation package");

  await openModuleManager(page);
  await page.getByRole("button", {
    name: "Install module package...",
    exact: true,
  }).click();

  await page.getByText(
    "2D Animation installed. Restart KatZ Studio to activate it.",
    { exact: true },
  ).waitFor({ timeout: 30000 });

  const installedMarker = path.join(
    profileDir,
    "user-data",
    "studio-modules",
    "animating",
    "installed.json",
  );

  assert.ok(
    fs.existsSync(installedMarker),
    "The external Animation installation marker was not created.",
  );

  const installedRecord = JSON.parse(
    fs.readFileSync(installedMarker, "utf8"),
  );

  assert.equal(installedRecord.moduleId, "animating");
  assert.equal(installedRecord.entry, animationEntry);
  assert.equal(installedRecord.appVersion, packageJson.version);

  console.log("  PASS Animation package installed into the isolated Electron user-data directory");

  console.log("\n[3/8] Restarting Electron to activate the external package");

  await electronApp.close();
  electronApp = null;

  page = await launchStudio();

  await page.locator("main.editor-layout").waitFor({
    state: "visible",
    timeout: 30000,
  });

  await openModuleManager(page);

  await moduleRow(page, "2D Animation")
    .getByText("External package installed", { exact: true })
    .waitFor({ timeout: 30000 });

  for (const moduleName of ["Video", "Music"]) {
    await moduleRow(page, moduleName).getByText(
      "Not installed — install its module package",
      { exact: true },
    ).waitFor({ timeout: 30000 });
  }

  // Close the module popover before interacting with workspace navigation.
  const managerDetails = page.locator("details.module-manager-menu");
  if (await managerDetails.evaluate(element => element.open)) {
    await managerDetails.locator(":scope > summary").click();
  }

  const externalAssetResponses = [];

  page.on("response", response => {
    try {
      const url = new URL(response.url());

      if (url.pathname.startsWith("/assets/")) {
        externalAssetResponses.push({
          path: url.pathname,
          status: response.status(),
        });
      }
    } catch {
      // Ignore non-URL response values.
    }
  });

  await setModuleEnabled(page, "2D Animation", true);

  await page.getByRole("button", {
    name: "2D Animation",
    exact: true,
  }).click();

  await page.locator("main.animation-studio").waitFor({
    state: "visible",
    timeout: 30000,
  });

  await page.waitForFunction(() => {
    const links = Array.from(
      document.querySelectorAll('link[data-katz-studio-module="animating"]'),
    );
    return links.length > 0 && links.every(link => link.sheet);
  }, { timeout: 30000 });

  const externalJsResponse = externalAssetResponses.find(item =>
    item.path.endsWith(".js") &&
    item.path.includes("AnimationStudio"),
  );

  const externalCssResponse = externalAssetResponses.find(item =>
    item.path.endsWith(".css") &&
    item.path.includes("AnimationStudio"),
  );

  assert.ok(
    externalJsResponse,
    `External Animation JavaScript was not requested. Responses: ${
      JSON.stringify(externalAssetResponses)
    }`,
  );
  assert.equal(externalJsResponse.status, 200);

  assert.ok(
    externalCssResponse,
    `External Animation CSS was not requested. Responses: ${
      JSON.stringify(externalAssetResponses)
    }`,
  );
  assert.equal(externalCssResponse.status, 200);

  console.log("  PASS Electron loaded Animation JavaScript from external module storage");
  console.log("  PASS Electron loaded the external Animation stylesheet");

  console.log("\n[Restore E2E] Restoring Drawing while Animation is active");

  const changedDrawingMarker = "drawing-current-before-restore-marker";

  const changedMarkerResult = await page.evaluate(
    async ({ key, marker }) => {
      const request = indexedDB.open("keyval-store");
      const db = await new Promise((resolve, reject) => {
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });

      const transaction = db.transaction("keyval", "readwrite");
      const transactionDone = new Promise((resolve, reject) => {
        transaction.oncomplete = resolve;
        transaction.onerror = () => reject(transaction.error);
        transaction.onabort = () => reject(
          transaction.error ?? new Error("Drawing marker update aborted."),
        );
      });

      const store = transaction.objectStore("keyval");
      const getRequest = store.get(key);
      const record = await new Promise((resolve, reject) => {
        getRequest.onsuccess = () => resolve(getRequest.result);
        getRequest.onerror = () => reject(getRequest.error);
      });

      if (!record) {
        db.close();
        throw new Error("The seeded Drawing project disappeared before restore.");
      }

      record.e2eMarker = marker;
      store.put(record, key);
      await transactionDone;
      db.close();

      return record.e2eMarker;
    },
    { key: drawingProjectKey, marker: changedDrawingMarker },
  );

  assert.equal(
    changedMarkerResult,
    changedDrawingMarker,
    "The isolated Drawing project should be changed before restoration.",
  );

  // Animation is active here, so Drawing's editor is unmounted during restore.
  await openModuleManager(page);

  const drawingRestoreRow = page.locator(".module-manager-row")
    .filter({ hasText: "Drawing" });

  // Electron's native confirmation UI is not consistently surfaced as a
  // Playwright dialog event. Accept it inside this isolated test renderer,
  // while recording the message so the confirmation path is still asserted.
  await page.evaluate(() => {
    window.__katzStudioE2EConfirmMessage = "";
    window.confirm = message => {
      window.__katzStudioE2EConfirmMessage = String(message);
      return true;
    };
  });

  await drawingRestoreRow.getByRole("button", {
    name: "Restore",
    exact: true,
  }).click();

  await page.waitForFunction(() => {
    const messages = Array.from(document.querySelectorAll(
      ".module-manager-note[role=\"status\"]",
    )).map(element => element.textContent ?? "");
    return messages.some(message =>
      message.startsWith("Restore completed for Drawing.") ||
      message.startsWith("Restore was stopped:") ||
      message.startsWith("Restore failed:"),
    );
  }, { timeout: 30000 });

  const restoreStatusMessages = await page.locator(
    ".module-manager-note[role=\"status\"]",
  ).allTextContents();
  const restoreTerminalMessage = restoreStatusMessages.find(message =>
    message.startsWith("Restore completed for Drawing.") ||
    message.startsWith("Restore was stopped:") ||
    message.startsWith("Restore failed:"),
  );

  assert.ok(
    restoreTerminalMessage?.startsWith("Restore completed for Drawing."),
    `Drawing restore did not complete: ${restoreStatusMessages.join(" | ")}`,
  );

  const confirmationMessage = await page.evaluate(
    () => window.__katzStudioE2EConfirmMessage,
  );

  assert.match(
    confirmationMessage,
    /Restore Drawing from this backup/,
    "The restore workflow must request explicit confirmation.",
  );

  const restoredDrawingMarker = await page.evaluate(async key => {
    const request = indexedDB.open("keyval-store");
    const db = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });

    const transaction = db.transaction("keyval", "readonly");
    const getRequest = transaction.objectStore("keyval").get(key);
    const record = await new Promise((resolve, reject) => {
      getRequest.onsuccess = () => resolve(getRequest.result);
      getRequest.onerror = () => reject(getRequest.error);
    });

    db.close();
    return record?.e2eMarker ?? null;
  }, drawingProjectKey);

  assert.equal(
    restoredDrawingMarker,
    "drawing-backup-project-marker",
    "Restore must reinstate the original Drawing project record.",
  );

  const postRestoreDirectories = await fsp.readdir(
    backupParent,
    { withFileTypes: true },
  );
  const postRestoreBackupNames = postRestoreDirectories
    .filter(entry =>
      entry.isDirectory() &&
      entry.name.startsWith("KatZ-Studio-drawing-") &&
      entry.name.endsWith(".katzbackup")
    )
    .map(entry => entry.name);

  assert.equal(
    postRestoreBackupNames.length,
    2,
    "Restore must leave both the selected backup and automatic rollback backup.",
  );

  const backupMarkers = [];

  for (const backupName of postRestoreBackupNames) {
    const directory = path.join(backupParent, backupName);
    const verification = await inspectStudioModuleBackup(directory);

    assert.equal(verification.ok, true, `Backup failed verification: ${backupName}`);
    assert.equal(verification.moduleId, "drawing");

    const manifest = JSON.parse(
      await fsp.readFile(path.join(directory, "backup.json"), "utf8"),
    );

    const indexedDbBackupEntries = manifest.entries.filter(entry =>
      entry.path.startsWith("browser/indexeddb/") &&
      entry.path.endsWith(".json"),
    );

    let projectRecord = null;

    for (const entry of indexedDbBackupEntries) {
      const candidate = JSON.parse(
        await fsp.readFile(
          path.join(directory, ...entry.path.split("/")),
          "utf8",
        ),
      );

      if (candidate.key === drawingProjectKey) {
        projectRecord = candidate;
        break;
      }
    }

    assert.ok(
      projectRecord,
      `Drawing active project record missing from ${backupName}`,
    );

    const markerPair = projectRecord.value?.entries?.find(
      pair => pair[0] === "e2eMarker",
    );

    assert.ok(markerPair, `Drawing marker missing from ${backupName}`);
    backupMarkers.push(markerPair[1]);
  }

  assert.deepEqual(
    backupMarkers.sort(),
    [
      "drawing-backup-project-marker",
      changedDrawingMarker,
    ].sort(),
    "The original backup and automatic rollback backup must preserve opposite project states.",
  );

  console.log("  PASS Drawing project was restored from the verified backup");
  console.log("  PASS Automatic rollback backup preserved the pre-restore project");
  console.log("  PASS Both backups independently passed SHA-256 verification");

  const drawingClickDispatched = await page.evaluate(() => {
    const button = Array.from(
      document.querySelectorAll(".workspace-mode-button"),
    ).find(item => item.textContent?.trim() === "Drawing");

    if (!button || button.disabled) return false;

    button.click();
    return true;
  });

  assert.equal(
    drawingClickDispatched,
    true,
    "Could not dispatch the Drawing workspace click.",
  );

  await waitForActiveWorkspace(page, "Drawing");

  await page.locator("main.animation-studio").waitFor({
    state: "detached",
    timeout: 15000,
  });

  console.log("\n[4/8] Confirming unavailable optional modules stay disabled");
  await openModuleManager(page);

  for (const moduleName of ["Video", "Music"]) {
    const row = moduleRow(page, moduleName);
    assert.equal(
      await row.locator("input").isChecked(),
      false,
      `${moduleName} must not be enabled without its package`,
    );
    assert.equal(
      await row.locator("input").isDisabled(),
      true,
      `${moduleName} must not be enabled before installation`,
    );
    await assertWorkspaceHidden(page, moduleName);
  }

  console.log("  PASS Video and Music remain unavailable until their packages are installed");

  console.log("\n[5/8] Verifying Animation lazy mount and unmount");
  await setModuleEnabled(page, "2D Animation", true);

  await page.getByRole("button", {
    name: "2D Animation",
    exact: true,
  }).click();

  await page.locator("main.animation-studio").waitFor({
    state: "visible",
    timeout: 30000,
  });

  await page.getByRole("button", {
    name: "Drawing",
    exact: true,
  }).click();

  await waitForActiveWorkspace(page, "Drawing");

  await page.locator("main.animation-studio").waitFor({
    state: "detached",
    timeout: 15000,
  });

  console.log("  PASS Animation editor unmounts when leaving its workspace");

  console.log("\n[6/8] Backing up Animation, uninstalling its package, and preserving project data");

  // Seed the Animation recovery key only after its editor has unmounted,
  // so the editor cannot overwrite this test marker.
  const animationRecoveryKey = "katz-studio.animationProject.recovery.v1";
  const animationRecoveryPayload = JSON.stringify({
    e2eMarker: "animation-uninstall-data-preserved",
  });

  await page.evaluate(({ key, value }) => {
    localStorage.setItem(key, value);
  }, {
    key: animationRecoveryKey,
    value: animationRecoveryPayload,
  });

  await setModuleEnabled(page, "2D Animation", false);
  await assertWorkspaceHidden(page, "2D Animation");
  await waitForActiveWorkspace(page, "Drawing");

  await page.locator("main.animation-studio").waitFor({
    state: "detached",
    timeout: 15000,
  });

  await openModuleManager(page);

  assert.equal(
    await moduleRow(page, "Drawing").locator("input").isChecked(),
    true,
  );
  assert.equal(
    await moduleRow(page, "Drawing").locator("input").isDisabled(),
    true,
    "The final enabled core workspace must not be disableable",
  );

  const animationRow = page.locator(".module-manager-row").filter({
    hasText: "2D Animation",
  });

  const animationActionLabels = await animationRow.getByRole("button").evaluateAll(
    buttons => buttons.map(button => [
      button.getAttribute("aria-label") || "",
      button.getAttribute("title") || "",
      button.innerText || button.textContent || "",
    ].join(" ").trim()),
  );

  const backupButtonIndex = animationActionLabels.findIndex(
    label => /back\s?up|create backup/i.test(label) && !/restore/i.test(label),
  );

  assert.ok(
    backupButtonIndex >= 0,
    `Could not find Animation backup action. Available actions: ${JSON.stringify(animationActionLabels)}`,
  );

  await animationRow.getByRole("button").nth(backupButtonIndex).click();

  // Wait for the backup to appear on disk rather than relying only on UI text.
  let animationBackupNames = [];
  const backupDeadline = Date.now() + 30000;

  while (Date.now() < backupDeadline) {
    const currentNames = await fsp.readdir(backupParent);
    animationBackupNames = currentNames.filter(
      name =>
        name.startsWith("KatZ-Studio-animating-") &&
        name.endsWith(".katzbackup"),
    );

    if (animationBackupNames.length > 0) break;

    await new Promise(resolve => setTimeout(resolve, 200));
  }

  assert.equal(
    animationBackupNames.length,
    1,
    `Expected one Animation backup, found: ${JSON.stringify(animationBackupNames)}`,
  );

  const animationBackupDirectory = path.join(
    backupParent,
    animationBackupNames[0],
  );

  const animationBackupVerification = await inspectStudioModuleBackup(
    animationBackupDirectory,
  );

  assert.equal(
    animationBackupVerification.ok,
    true,
    "The Animation backup must pass its SHA-256 verification",
  );
  assert.equal(animationBackupVerification.moduleId, "animating");

  const animationBackupManifest = JSON.parse(
    await fsp.readFile(
      path.join(animationBackupDirectory, "backup.json"),
      "utf8",
    ),
  );

  const animationLocalStorageEntry = animationBackupManifest.entries.find(
    entry => entry.path === "browser/localStorage.json",
  );

  assert.ok(
    animationLocalStorageEntry,
    "Animation backup must contain its scoped localStorage snapshot",
  );

  const animationLocalStorageSnapshot = JSON.parse(
    await fsp.readFile(
      path.join(animationBackupDirectory, "browser/localStorage.json"),
      "utf8",
    ),
  );

  const backedUpAnimationRecovery = animationLocalStorageSnapshot.entries.find(
    pair => pair[0] === animationRecoveryKey,
  );

  assert.ok(
    backedUpAnimationRecovery,
    "Animation recovery data must be included in the backup",
  );
  assert.equal(
    backedUpAnimationRecovery[1],
    animationRecoveryPayload,
    "The backup must preserve the Animation project marker",
  );

  console.log("  PASS Animation backup was created and passed SHA-256 verification");
  console.log("  PASS Animation recovery data is present in the verified backup");

  // The E2E-only IPC handler selects the one matching backup from backupParent.
  await page.evaluate(() => {
    window.confirm = () => true;
  });

  await animationRow.getByRole("button", {
    name: /uninstall/i,
  }).click();

  await page.getByText(/2D Animation was uninstalled/i).waitFor({
    state: "visible",
    timeout: 30000,
  });

  const animationInstallRoot = path.join(
    profileDir,
    "user-data",
    "studio-modules",
    "animating",
  );

  let animationInstallRootExists = true;
  try {
    await fsp.access(animationInstallRoot);
  } catch {
    animationInstallRootExists = false;
  }

  assert.equal(
    animationInstallRootExists,
    false,
    "Uninstall must remove the Animation package directory",
  );

  assert.equal(
    await page.evaluate(key => localStorage.getItem(key), animationRecoveryKey),
    animationRecoveryPayload,
    "Uninstall must preserve live browser project data",
  );

  const postUninstallVerification = await inspectStudioModuleBackup(
    animationBackupDirectory,
  );

  assert.equal(
    postUninstallVerification.ok,
    true,
    "The verified backup must remain intact after uninstall",
  );

  await assertWorkspaceHidden(page, "2D Animation");

  const uninstalledAnimationRow = moduleRow(page, "2D Animation");

  assert.equal(
    await uninstalledAnimationRow.locator("input").isChecked(),
    false,
  );
  assert.equal(
    await uninstalledAnimationRow.locator("input").isDisabled(),
    true,
    "An uninstalled package cannot be re-enabled",
  );

  console.log("  PASS Uninstall removed Animation code only");
  console.log("  PASS Live project data and the verified backup both remain intact");

  console.log("\n[7/8] Reinstalling Animation and saving module preferences");

  await page.getByRole("button", {
    name: "Install module package...",
    exact: true,
  }).click();

  await page.locator(".module-manager-row").filter({
    hasText: "2D Animation",
  }).getByText(/External package installed/i).waitFor({
    state: "visible",
    timeout: 30000,
  });

  await setModuleEnabled(page, "2D Animation", true);

  const expectedSettings = {
    drawing: true,
    animating: true,
    video: false,
    music: false,
  };

  await verifySavedSettings(page, expectedSettings);

  const beforeRestart = await page.evaluate(key =>
    JSON.parse(localStorage.getItem(key)),
  moduleSettingsKey);

  assert.deepEqual(beforeRestart, expectedSettings);

  assert.equal(
    await page.evaluate(key => localStorage.getItem(key), animationRecoveryKey),
    animationRecoveryPayload,
    "Animation recovery data must still be present after reinstall",
  );

  console.log("  PASS Reinstalled Animation can be enabled again");
  console.log("  PASS Only installed workspaces are enabled and saved");

  console.log("\n[8/8] Restarting Electron and verifying the reinstalled external package");

  await electronApp.close();
  electronApp = null;

  page = await launchStudio();

  await page.locator("main.editor-layout").waitFor({
    state: "visible",
    timeout: 30000,
  });

  await page.waitForFunction(() =>
    document.querySelectorAll(".workspace-mode-button").length === 2,
  { timeout: 30000 });

  const restartSnapshot = await page.evaluate(key => ({
    settings: localStorage.getItem(key),
    workspaceMode: localStorage.getItem("katz-studio.workspaceMode"),
    buttons: Array.from(
      document.querySelectorAll(".workspace-mode-button"),
    ).map(button => ({
      text: button.textContent?.trim(),
      active: button.getAttribute("aria-pressed"),
    })),
  }), moduleSettingsKey);

  console.log(
    "  Restart diagnostics:",
    JSON.stringify(restartSnapshot),
  );

  assert.deepEqual(
    JSON.parse(restartSnapshot.settings || "null"),
    expectedSettings,
    "Module settings were not restored from the Electron profile",
  );

  assert.equal(
    restartSnapshot.buttons.length,
    2,
    "Restarted navigation should contain exactly Drawing and Animation",
  );

  assert.ok(
    restartSnapshot.buttons.some(button => button.text === "Drawing"),
  );
  assert.ok(
    restartSnapshot.buttons.some(button => button.text === "2D Animation"),
  );

  assert.equal(
    await page.evaluate(key => localStorage.getItem(key), animationRecoveryKey),
    animationRecoveryPayload,
    "Animation project data must survive Electron restart",
  );

  await assertWorkspaceHidden(page, "Video");
  await assertWorkspaceHidden(page, "Music");

  // A fresh Electron process must load the reinstalled external package from
  // disk; this also checks that the package was not silently bundled in core.
  await page.getByRole("button", {
    name: "2D Animation",
    exact: true,
  }).click();

  await page.locator("main.animation-studio").waitFor({
    state: "visible",
    timeout: 30000,
  });

  await page.getByRole("button", {
    name: "Drawing",
    exact: true,
  }).click();

  await waitForActiveWorkspace(page, "Drawing");

  await page.locator("main.animation-studio").waitFor({
    state: "detached",
    timeout: 15000,
  });

  console.log("  PASS Reinstalled Animation loads in a fresh Electron process");
  console.log("  PASS Animation still lazy-unmounts after restart");

  const afterRestart = await page.evaluate(key =>
    JSON.parse(localStorage.getItem(key)),
  moduleSettingsKey);

  assert.deepEqual(afterRestart, expectedSettings);
  await waitForActiveWorkspace(page, "Drawing");

  assert.deepEqual(
    pageErrors,
    [],
    `Renderer errors occurred: ${pageErrors.join("; ")}`,
  );

  console.log("  PASS Disabled modules remain disabled after Electron restart");
  console.log("  PASS Workspace preferences survive restart");
  console.log("\nPASS: KatZ Studio module manager Electron E2E completed.");
} finally {
  if (electronApp) {
    await electronApp.close().catch(() => {});
  }

  await fsp.rm(workRoot, { recursive: true, force: true });
  console.log("Isolated module test profile cleaned up.");
}
