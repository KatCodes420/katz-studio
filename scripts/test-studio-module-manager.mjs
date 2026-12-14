import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { strToU8, unzipSync, zipSync } from "fflate";
import {
  createStudioModuleManager,
  inspectStudioModuleArchive,
} from "../electron/studio-module-manager.mjs";
import { createStudioModuleBackupManager } from "../electron/studio-module-backup.mjs";

const appVersion = JSON.parse(
  fs.readFileSync("package.json", "utf8"),
).version;

const packageDirectory = path.resolve("release/studio-modules");

if (!fs.existsSync(packageDirectory)) {
  throw new Error("Module packages are missing. Run npm run modules:package first.");
}

const currentBuildManifest = JSON.parse(
  fs.readFileSync("dist/.vite/manifest.json", "utf8"),
);

const expectedModuleEntries = {
  animating: "src/components/AnimationStudio.tsx",
  video: "src/components/VideoStudio.tsx",
  music: "src/components/MusicStudio.tsx",
};

const currentPackages = new Map();

for (const filename of fs.readdirSync(packageDirectory)
  .filter(name => name.endsWith(".katzmodule"))
  .sort()) {
  const archive = unzipSync(
    fs.readFileSync(path.join(packageDirectory, filename)),
  );
  const manifestBytes = archive["module.json"];
  if (!manifestBytes) continue;

  const packageManifest = JSON.parse(
    new TextDecoder().decode(manifestBytes),
  );
  const entryKey = expectedModuleEntries[packageManifest.moduleId];

  if (
    entryKey &&
    packageManifest.requiredAppVersion === appVersion &&
    packageManifest.entry === currentBuildManifest[entryKey]?.file
  ) {
    currentPackages.set(packageManifest.moduleId, filename);
  }
}

assert.equal(
  currentPackages.size,
  3,
  "Expected current-build packages for Animation, Video and Music. Run npm run modules:package.",
);

const packageFiles = [
  currentPackages.get("animating"),
  currentPackages.get("music"),
  currentPackages.get("video"),
];

const temporaryRoot = fs.mkdtempSync(
  path.join(os.tmpdir(), "katz-studio-module-manager-"),
);

try {
  const manager = createStudioModuleManager({
    modulesRoot: path.join(temporaryRoot, "installed-modules"),
    appVersion,
  });

  const initial = manager.getStatus();

  assert.equal(initial.modules.find(module => module.id === "drawing").removable, false);
  assert.equal(initial.modules.filter(module => module.installed).length, 1);
  console.log("PASS: Drawing remains a core, non-removable module.");

  const installedIds = new Set();

  for (const filename of packageFiles) {
    const archivePath = path.join(packageDirectory, filename);
    const bytes = fs.readFileSync(archivePath);
    const inspected = inspectStudioModuleArchive(bytes, appVersion);

    assert.ok(!installedIds.has(inspected.moduleId));
    installedIds.add(inspected.moduleId);

    const result = manager.installFromArchive(archivePath);

    assert.equal(result.ok, true);
    assert.equal(result.changed, true);
    assert.equal(result.moduleId, inspected.moduleId);

    const status = manager.getStatus();
    const installed = status.modules.find(module => module.id === inspected.moduleId);

    assert.equal(installed.installed, true);
    assert.equal(installed.healthy, true);
    assert.ok(installed.entryUrl.startsWith("/assets/"));
    assert.ok(Array.isArray(installed.styleUrls));
    assert.ok(installed.styleUrls.length > 0);
    for (const styleUrl of installed.styleUrls) {
      assert.ok(styleUrl.startsWith("/assets/"));
    }
    assert.ok(manager.resolveModuleAsset(inspected.moduleId, inspected.entry));

    const repeated = manager.installFromArchive(archivePath);
    assert.equal(repeated.changed, false);

    assert.equal(
      manager.resolveModuleAsset(inspected.moduleId, "../../package.json"),
      null,
    );

    console.log(`PASS: ${inspected.displayName} archive validation and installation.`);
  }

  assert.deepEqual(
    [...installedIds].sort(),
    ["animating", "music", "video"],
  );

  const exampleArchive = fs.readFileSync(
    path.join(packageDirectory, packageFiles[0]),
  );

  assert.throws(
    () => inspectStudioModuleArchive(exampleArchive, "0.0.0"),
    /incompatible/,
  );
  console.log("PASS: Packages for a different app version are rejected.");

  const unsafeArchive = zipSync({
    "../escape.txt": strToU8("unsafe"),
  });

  assert.throws(
    () => inspectStudioModuleArchive(unsafeArchive, appVersion),
    /Unsafe module archive path/,
  );
  console.log("PASS: ZIP path traversal is rejected.");

  const tamperedEntries = unzipSync(exampleArchive);
  const exampleManifest = JSON.parse(
    new TextDecoder().decode(tamperedEntries["module.json"]),
  );
  const firstFile = exampleManifest.files[0];

  tamperedEntries[firstFile.path] = strToU8("modified payload");

  const tamperedArchive = zipSync(tamperedEntries);

  assert.throws(
    () => inspectStudioModuleArchive(tamperedArchive, appVersion),
    /integrity check failed/,
  );
  console.log("PASS: Modified package payloads are rejected.");

  // Create genuine verified browser-only backups for the uninstall tests.
  const backupManager = createStudioModuleBackupManager({ appVersion });
  const backupParent = path.join(temporaryRoot, "module-backups");
  fs.mkdirSync(backupParent, { recursive: true });
  const backupOwner = 7319;

  async function createBrowserBackup(moduleId, marker) {
    const started = await backupManager.beginBackup(
      moduleId,
      backupParent,
      backupOwner,
    );

    assert.equal(started.ok, true);

    await backupManager.writeBrowserEntry(
      started.token,
      "browser/localStorage.json",
      JSON.stringify({
        moduleId,
        entries: [[`${moduleId}-e2e-marker`, marker]],
      }),
      backupOwner,
    );

    const finished = await backupManager.finalizeBackup(
      started.token,
      backupOwner,
    );

    assert.equal(finished.ok, true);
    assert.equal(finished.verified, true);
    return finished.directoryPath;
  }

  const animationBackup = await createBrowserBackup(
    "animating",
    "animation-data-preserved",
  );
  const musicBackup = await createBrowserBackup(
    "music",
    "music-data-preserved",
  );

  // A backup from before the current installation must not authorize removal.
  const animationInstallMarker = path.join(
    temporaryRoot,
    "installed-modules",
    "animating",
    "installed.json",
  );
  const animationInstallRecord = JSON.parse(
    fs.readFileSync(animationInstallMarker, "utf8"),
  );
  const oldBackup = path.join(backupParent, "old-animation.katzbackup");
  fs.cpSync(animationBackup, oldBackup, { recursive: true });

  const oldManifestPath = path.join(oldBackup, "backup.json");
  const oldManifest = JSON.parse(fs.readFileSync(oldManifestPath, "utf8"));
  oldManifest.createdAt = new Date(
    Date.parse(animationInstallRecord.installedAt) - 60_000,
  ).toISOString();
  fs.writeFileSync(oldManifestPath, JSON.stringify(oldManifest, null, 2));

  await assert.rejects(
    () => manager.uninstallWithBackup("animating", oldBackup),
    /created after this module was installed/,
  );
  console.log("PASS: A backup older than the installed module is rejected.");

  await assert.rejects(
    () => manager.uninstallWithBackup("animating", musicBackup),
    /belongs to music, not animating/,
  );
  console.log("PASS: A backup belonging to another module is rejected.");

  const protectedProjectDirectory = path.join(
    temporaryRoot,
    "unrelated-user-projects",
  );
  fs.mkdirSync(protectedProjectDirectory, { recursive: true });
  const protectedProjectFile = path.join(
    protectedProjectDirectory,
    "must-survive-uninstall.txt",
  );
  fs.writeFileSync(protectedProjectFile, "user-project-data");

  const beforeUninstall = manager.getStatus();
  const videoBefore = beforeUninstall.modules.find(
    module => module.id === "video",
  );
  assert.equal(videoBefore.installed, true);
  assert.equal(videoBefore.healthy, true);

  const videoEntryPath = videoBefore.entryUrl.slice(1);
  const videoFileBefore = manager.resolveModuleAsset("video", videoEntryPath);
  assert.ok(videoFileBefore);
  assert.ok(fs.existsSync(videoFileBefore));

  const uninstallResult = await manager.uninstallWithBackup(
    "animating",
    animationBackup,
  );

  assert.equal(uninstallResult.ok, true);
  assert.equal(uninstallResult.changed, true);
  assert.equal(uninstallResult.cleanupPending, false);

  const afterUninstall = manager.getStatus();
  const animationAfter = afterUninstall.modules.find(
    module => module.id === "animating",
  );
  const videoAfter = afterUninstall.modules.find(
    module => module.id === "video",
  );
  const musicAfter = afterUninstall.modules.find(
    module => module.id === "music",
  );

  assert.equal(animationAfter.installed, false);
  assert.equal(animationAfter.removable, false);
  assert.equal(manager.resolveInstalledModuleAsset(videoEntryPath), videoFileBefore);
  assert.equal(videoAfter.installed, true);
  assert.equal(videoAfter.healthy, true);
  assert.equal(musicAfter.installed, true);
  assert.equal(musicAfter.healthy, true);

  assert.equal(fs.existsSync(videoFileBefore), true);
  assert.equal(
    fs.readFileSync(protectedProjectFile, "utf8"),
    "user-project-data",
  );
  assert.equal(fs.existsSync(animationBackup), true);

  console.log("PASS: Uninstall removes only the selected module code.");
  console.log("PASS: Other installed modules remain healthy.");
  console.log("PASS: Project data and the verified backup remain untouched.");

  // The original package can be installed again after safe removal.
  const animationArchivePath = path.join(
    packageDirectory,
    currentPackages.get("animating"),
  );
  const reinstalled = manager.installFromArchive(animationArchivePath);

  assert.equal(reinstalled.ok, true);
  assert.equal(reinstalled.changed, true);

  const animationReinstalled = manager.getStatus().modules.find(
    module => module.id === "animating",
  );
  assert.equal(animationReinstalled.installed, true);
  assert.equal(animationReinstalled.healthy, true);

  console.log("PASS: An uninstalled module can be installed and verified again.");

  const statusBeforeTamper = manager.getStatus();
  const installedModule = statusBeforeTamper.modules.find(
    module => module.id === exampleManifest.moduleId,
  );

  const installedRoot = path.join(
    temporaryRoot,
    "installed-modules",
    exampleManifest.moduleId,
    appVersion,
  );

  fs.writeFileSync(
    path.join(installedRoot, firstFile.path),
    "locally modified",
  );

  const statusAfterTamper = manager.getStatus().modules.find(
    module => module.id === exampleManifest.moduleId,
  );

  assert.equal(statusAfterTamper.installed, true);
  assert.equal(statusAfterTamper.healthy, false);
  assert.equal(
    manager.resolveModuleAsset(exampleManifest.moduleId, firstFile.path),
    null,
  );

  console.log("PASS: Modified installed files fail integrity verification.");
  console.log("\nAll studio module manager tests passed.");
} finally {
  fs.rmSync(temporaryRoot, { recursive: true, force: true });
}
