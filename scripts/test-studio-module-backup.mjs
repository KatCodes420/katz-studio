import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  createStudioModuleBackupManager,
  inspectStudioModuleBackup,
} from "../electron/studio-module-backup.mjs";

const appVersion = JSON.parse(
  await fs.readFile("package.json", "utf8"),
).version;

const root = await fs.mkdtemp(
  path.join(os.tmpdir(), "katz-module-backup-test-"),
);

try {
  const parent = path.join(root, "backup-destination");
  const videoRoot = path.join(root, "video-studio");
  const vaultFile = path.join(root, "music-vault.v1.json");

  await fs.mkdir(path.join(videoRoot, "media"), { recursive: true });
  await fs.mkdir(path.join(videoRoot, "projects", "backups"), {
    recursive: true,
  });
  await fs.mkdir(parent, { recursive: true });

  await fs.writeFile(
    path.join(videoRoot, "media", "source-video.mp4"),
    Buffer.from([0, 1, 2, 3, 4, 5]),
  );
  await fs.writeFile(
    path.join(videoRoot, "projects", "project.json"),
    JSON.stringify({ id: "video-project-test", clips: [] }),
  );
  await fs.writeFile(
    path.join(videoRoot, "projects", "backups", "autosave.json"),
    JSON.stringify({ savedAt: 123 }),
  );
  await fs.writeFile(
    path.join(videoRoot, "media.json"),
    JSON.stringify([{ id: "test-media" }]),
  );
  await fs.writeFile(vaultFile, JSON.stringify({
    format: "encrypted-test-vault",
    ciphertext: "opaque-encrypted-payload",
  }));

  const manager = createStudioModuleBackupManager({
    appVersion,
    videoStorageRoot: videoRoot,
    musicVaultFile: vaultFile,
  });

  // Video: verifies that the complete native project/media tree is copied.
  const videoStart = await manager.beginBackup("video", parent, 101);
  assert.equal(videoStart.ok, true);
  assert.equal(videoStart.nativeFileCount, 4);

  await manager.writeBrowserEntry(
    videoStart.token,
    "browser/localStorage.json",
    JSON.stringify({ entries: [] }),
    101,
  );

  await manager.writeBrowserEntry(
    videoStart.token,
    "browser/indexeddb/dmlkZW8tcHJvamVjdA.json",
    JSON.stringify({
      key: "video-project-test",
      value: { schemaVersion: 1 },
    }),
    101,
  );

  await assert.rejects(
    manager.writeBrowserEntry(
      videoStart.token,
      "browser/../../escape.json",
      "{}",
      101,
    ),
    /Only approved browser storage backup paths are allowed/,
  );

  const videoResult = await manager.finalizeBackup(videoStart.token, 101);
  assert.equal(videoResult.verified, true);
  assert.equal(videoResult.moduleId, "video");

  const videoBackup = path.join(parent, videoResult.directoryName);
  const videoVerified = await inspectStudioModuleBackup(videoBackup);

  assert.equal(videoVerified.fileCount, 6);
  assert.ok(
    await fs.readFile(
      path.join(videoBackup, "native", "video-studio", "media", "source-video.mp4"),
  ).then(bytes => bytes.equals(Buffer.from([0, 1, 2, 3, 4, 5]))),
  );
  assert.ok(
    await fs.readFile(
      path.join(videoBackup, "native", "video-studio", "projects", "project.json"),
      "utf8",
    ).then(text => text.includes("video-project-test")),
  );

  console.log("PASS: Video projects, media, backups and metadata are included.");

  // Music: preserves the opaque encrypted vault file without decrypting it.
  const musicStart = await manager.beginBackup("music", parent, 202);
  assert.equal(musicStart.nativeFileCount, 1);

  await manager.writeBrowserEntry(
    musicStart.token,
    "browser/localStorage.json",
    JSON.stringify({
      entries: [
        ["katz-studio.music-project.v1", "encrypted-project-envelope"],
      ],
    }),
    202,
  );

  await manager.writeBrowserEntry(
    musicStart.token,
    "browser/indexeddb/bXVzaWMtYXVkaW8tY2h1bms.json",
    JSON.stringify({
      key: "katz-studio:music-audio:v1:test:generation:one:chunk:0",
      value: "encrypted-audio-chunk",
    }),
    202,
  );

  const musicResult = await manager.finalizeBackup(musicStart.token, 202);
  assert.equal(musicResult.verified, true);

  const musicBackup = path.join(parent, musicResult.directoryName);
  const musicVault = await fs.readFile(
    path.join(musicBackup, "native", "music-vault.v1.json"),
    "utf8",
  );

  assert.ok(musicVault.includes("opaque-encrypted-payload"));


  // Music restore: verify the vault callback receives the original verified file.
  const musicRestore = await manager.openRestore("music", musicBackup, 202);
  assert.equal(musicRestore.ok, true);
  assert.equal(musicRestore.moduleId, "music");
  assert.ok(musicRestore.browserEntries.length > 0);

  const musicBrowserEntry = await manager.readRestoreEntry(
    musicRestore.token,
    musicRestore.browserEntries[0],
    202,
  );

  assert.ok(musicBrowserEntry.contents.includes("encrypted-audio-chunk"));

  let restoredVaultPath = null;
  const musicNativeRestore = await manager.applyNativeRestore(
    musicRestore.token,
    202,
    async sourcePath => {
      restoredVaultPath = sourcePath;
      const contents = await fs.readFile(sourcePath, "utf8");
      assert.ok(contents.includes("opaque-encrypted-payload"));
      return { restored: true };
    },
  );

  assert.equal(musicNativeRestore.vaultRestored, true);
  assert.deepEqual(musicNativeRestore.vaultStatus, { restored: true });
  assert.ok(restoredVaultPath);
  await manager.finishRestore(musicRestore.token, 202);

  console.log("PASS: Music restore validates encrypted vault and browser records.");

  console.log("PASS: Music backup preserves the encrypted vault and audio records.");

  // Video restore: verify backup reads, ownership, and pre-restore rollback.
  const videoRestore = await manager.openRestore("video", videoBackup, 601);

  assert.equal(videoRestore.ok, true);
  assert.equal(videoRestore.moduleId, "video");
  assert.ok(videoRestore.browserEntries.includes("browser/localStorage.json"));
  assert.ok(videoRestore.nativeEntries.some(entry =>
    entry.endsWith("source-video.mp4")
  ));

  const savedBrowserEntry = await manager.readRestoreEntry(
    videoRestore.token,
    "browser/localStorage.json",
    601,
  );

  assert.ok(savedBrowserEntry.contents.includes('"entries"'));

  await assert.rejects(
    manager.readRestoreEntry(
      videoRestore.token,
      "browser/localStorage.json",
      602,
    ),
    /invalid or expired/,
  );

  await assert.rejects(
    manager.openRestore("music", videoBackup, 601),
    /belongs to video/,
  );

  const sourceMediaPath = path.join(
    videoRoot,
    "media",
    "source-video.mp4",
  );

  // Simulate newer current user data. The automatic rollback backup must
  // preserve this before the selected older backup is applied.
  await fs.writeFile(sourceMediaPath, "pre-restore-current-version");

  const rollbackStart = await manager.beginRestoreRollback(
    videoRestore.token,
    601,
  );

  assert.equal(rollbackStart.ok, true);

  await manager.writeBrowserEntry(
    rollbackStart.token,
    "browser/localStorage.json",
    JSON.stringify({
      format: "katz-studio-module-local-storage",
      schemaVersion: 1,
      moduleId: "video",
      entries: [],
    }),
    601,
  );

  const rollbackResult = await manager.finalizeBackup(
    rollbackStart.token,
    601,
  );

  assert.equal(rollbackResult.verified, true);
  assert.ok(rollbackResult.directoryPath);

  const nativeVideoRestore = await manager.applyNativeRestore(
    videoRestore.token,
    601,
  );

  assert.equal(nativeVideoRestore.ok, true);
  assert.equal(nativeVideoRestore.moduleId, "video");
  assert.equal(nativeVideoRestore.restoredFiles, 4);

  assert.deepEqual(
    await fs.readFile(sourceMediaPath),
    Buffer.from([0, 1, 2, 3, 4, 5]),
    "The selected Video backup must restore the original media file.",
  );

  const verifiedRollback = await inspectStudioModuleBackup(
    rollbackResult.directoryPath,
  );

  assert.equal(verifiedRollback.moduleId, "video");

  assert.equal(
    await fs.readFile(
      path.join(
        rollbackResult.directoryPath,
        "native",
        "video-studio",
        "media",
        "source-video.mp4",
      ),
      "utf8",
    ),
    "pre-restore-current-version",
    "The pre-restore backup must preserve the newer original media.",
  );

  await manager.finishRestore(videoRestore.token, 601);

  console.log("PASS: Verified Video restore and pre-restore rollback backup.");
  console.log("PASS: Restore sessions reject another renderer and wrong module backups.");

  // Drawing and Animation: browser-only module backups are supported.
  for (const moduleId of ["drawing", "animating"]) {
    const started = await manager.beginBackup(moduleId, parent, 303);

    await manager.writeBrowserEntry(
      started.token,
      "browser/localStorage.json",
      JSON.stringify({ entries: [] }),
      303,
    );

    const finished = await manager.finalizeBackup(started.token, 303);
    assert.equal(finished.moduleId, moduleId);
    assert.equal(finished.verified, true);
  }

  console.log("PASS: Drawing and Animation browser-only backups are supported.");

  // A token cannot be used by another renderer.
  const ownership = await manager.beginBackup("drawing", parent, 404);

  await assert.rejects(
    manager.writeBrowserEntry(
      ownership.token,
      "browser/localStorage.json",
      "{}",
      405,
    ),
    /invalid or expired/,
  );

  await manager.abortBackup(ownership.token, 404);

  console.log("PASS: Backup sessions are bound to their requesting renderer.");

  // A damaged backup must not pass verification.
  const videoManifest = JSON.parse(
    await fs.readFile(path.join(videoBackup, "backup.json"), "utf8"),
  );

  const mediaRecord = videoManifest.entries.find(entry =>
    entry.path.endsWith("source-video.mp4")
  );

  await fs.writeFile(
    path.join(videoBackup, ...mediaRecord.path.split("/")),
    "tampered",
  );

  await assert.rejects(
    inspectStudioModuleBackup(videoBackup),
    /missing or has changed|integrity check failed/,
  );

  console.log("PASS: Modified backup data fails verification.");

  // Original user files must remain unchanged after the backup.
  const originalVideo = await fs.readFile(
    path.join(videoRoot, "media", "source-video.mp4"),
  );

  assert.deepEqual(originalVideo, Buffer.from([0, 1, 2, 3, 4, 5]));

  console.log("PASS: Creating a backup does not modify source project data.");
  console.log("\nAll module backup tests passed.");
} finally {
  await fs.rm(root, { recursive: true, force: true });
}
