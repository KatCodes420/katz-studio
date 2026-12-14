import {
  createHash,
  randomUUID,
} from "node:crypto";
import {
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { createReadStream } from "node:fs";
import path from "node:path";

const MODULE_IDS = new Set([
  "drawing",
  "animating",
  "video",
  "music",
]);

const MAX_BROWSER_ENTRY_BYTES = 64 * 1024 * 1024;
const MAX_BACKUP_BYTES = 64 * 1024 * 1024 * 1024;
const MAX_BACKUP_ENTRIES = 200_000;

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

async function hashFile(filePath) {
  const hash = createHash("sha256");
  let size = 0;

  for await (const chunk of createReadStream(filePath)) {
    size += chunk.byteLength;
    hash.update(chunk);
  }

  return { size, sha256: hash.digest("hex") };
}

function isInside(parent, candidate) {
  const relative = path.relative(
    path.resolve(parent),
    path.resolve(candidate),
  );

  return (
    relative !== "" &&
    relative !== ".." &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative)
  );
}

function isSafeBackupRelativePath(relativePath) {
  if (
    typeof relativePath !== "string" ||
    !relativePath ||
    relativePath.includes("\\") ||
    relativePath.includes("\0") ||
    relativePath.startsWith("/") ||
    path.posix.isAbsolute(relativePath) ||
    path.posix.normalize(relativePath) !== relativePath
  ) {
    return false;
  }

  const parts = relativePath.split("/");

  if (
    parts.some(part =>
      !part ||
      part === "." ||
      part === ".." ||
      /[\\/\0-\x1f\x7f<>:"|?*]/.test(part) ||
      part.endsWith(".") ||
      part.endsWith(" ") ||
      /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\..*)?$/i.test(part)
    )
  ) {
    return false;
  }

  if (relativePath === "browser/localStorage.json") {
    return true;
  }

  if (
    parts.length === 3 &&
    parts[0] === "browser" &&
    parts[1] === "indexeddb" &&
    /^[A-Za-z0-9_-]+\.json$/.test(parts[2])
  ) {
    return true;
  }

  if (relativePath === "native/music-vault.v1.json") {
    return true;
  }

  return (
    parts[0] === "native" &&
    parts[1] === "video-studio" &&
    parts.length >= 3
  );
}

async function recordFile(root, relativePath) {
  const absolute = path.resolve(root, ...relativePath.split("/"));

  if (!isInside(root, absolute)) {
    throw new Error("Backup file escaped its staging directory.");
  }

  const info = await lstat(absolute);

  if (!info.isFile() || info.isSymbolicLink()) {
    throw new Error(`Backup entry is not a regular file: ${relativePath}`);
  }

  const digest = await hashFile(absolute);

  return {
    path: relativePath,
    size: digest.size,
    sha256: digest.sha256,
  };
}

async function copyNativeDirectory(sourceRoot, destinationRoot, stagingRoot) {
  if (!sourceRoot) return [];

  let source;
  try {
    source = await realpath(sourceRoot);
  } catch (error) {
    if (error?.code === "ENOENT") return [];
    throw error;
  }

  const sourceInfo = await lstat(source);

  if (!sourceInfo.isDirectory() || sourceInfo.isSymbolicLink()) {
    throw new Error("Video storage root is not a safe directory.");
  }

  if (
    path.resolve(source) === path.resolve(destinationRoot) ||
    isInside(source, destinationRoot)
  ) {
    throw new Error("The backup destination cannot be inside Video storage.");
  }

  const records = [];

  async function walk(currentSource, currentDestination, relative = "") {
    const entries = await readdir(currentSource, { withFileTypes: true });

    for (const entry of entries) {
      const sourcePath = path.join(currentSource, entry.name);
      const nextRelative = relative
        ? `${relative}/${entry.name}`
        : entry.name;
      const destinationPath = path.join(currentDestination, entry.name);

      const info = await lstat(sourcePath);

      if (info.isSymbolicLink()) {
        throw new Error(
          `Video backup contains a symbolic link; refusing an incomplete backup: ${nextRelative}`,
        );
      }

      if (info.isDirectory()) {
        await mkdir(destinationPath, { recursive: true, mode: 0o700 });
        await walk(sourcePath, destinationPath, nextRelative);
        continue;
      }

      if (!info.isFile()) {
        throw new Error(
          `Video backup contains an unsupported filesystem entry: ${nextRelative}`,
        );
      }

      const relativePath = `native/video-studio/${nextRelative}`;

      if (!isSafeBackupRelativePath(relativePath)) {
        throw new Error(`Unsafe Video backup path: ${relativePath}`);
      }

      await copyFile(sourcePath, destinationPath);

      const record = await recordFile(stagingRoot, relativePath);
      records.push(record);
    }
  }

  await mkdir(destinationRoot, { recursive: true, mode: 0o700 });
  await walk(source, destinationRoot);

  return records;
}

async function collectBackupFiles(root, relative = "") {
  const directory = relative
    ? path.join(root, ...relative.split("/"))
    : root;

  const entries = await readdir(directory, { withFileTypes: true });
  const result = [];

  for (const entry of entries) {
    const next = relative
      ? `${relative}/${entry.name}`
      : entry.name;
    const absolute = path.join(directory, entry.name);
    const info = await lstat(absolute);

    if (info.isSymbolicLink()) {
      throw new Error(`Backup contains a symbolic link: ${next}`);
    }

    if (info.isDirectory()) {
      result.push(...await collectBackupFiles(root, next));
    } else if (info.isFile()) {
      result.push(next);
    } else {
      throw new Error(`Backup contains an unsupported entry: ${next}`);
    }
  }

  return result;
}

export async function inspectStudioModuleBackup(directory) {
  if (typeof directory !== "string" || !directory.trim()) {
    throw new Error("A backup directory is required.");
  }

  const root = path.resolve(directory);
  const rootInfo = await lstat(root);

  if (!rootInfo.isDirectory() || rootInfo.isSymbolicLink()) {
    throw new Error("The selected backup is not a regular directory.");
  }

  const realRoot = await realpath(root);
  const manifestPath = path.join(realRoot, "backup.json");
  const manifestInfo = await lstat(manifestPath);

  if (!manifestInfo.isFile() || manifestInfo.isSymbolicLink()) {
    throw new Error("The backup manifest is missing or unsafe.");
  }

  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));

  if (
    !manifest ||
    typeof manifest !== "object" ||
    manifest.format !== "katz-studio-module-backup" ||
    manifest.schemaVersion !== 1 ||
    !MODULE_IDS.has(manifest.moduleId) ||
    typeof manifest.appVersion !== "string" ||
    typeof manifest.createdAt !== "string" ||
    !Array.isArray(manifest.entries) ||
    manifest.entries.length > MAX_BACKUP_ENTRIES
  ) {
    throw new Error("The selected module backup has an invalid manifest.");
  }

  const declared = new Set();
  let totalBytes = 0;

  for (const entry of manifest.entries) {
    if (
      !entry ||
      typeof entry !== "object" ||
      !isSafeBackupRelativePath(entry.path) ||
      declared.has(entry.path) ||
      !Number.isSafeInteger(entry.size) ||
      entry.size < 0 ||
      typeof entry.sha256 !== "string" ||
      !/^[a-f0-9]{64}$/.test(entry.sha256)
    ) {
      throw new Error("The backup contains an invalid file record.");
    }

    const absolute = path.resolve(realRoot, ...entry.path.split("/"));

    if (!isInside(realRoot, absolute)) {
      throw new Error(`Backup path escapes its root: ${entry.path}`);
    }

    const info = await lstat(absolute);

    if (
      !info.isFile() ||
      info.isSymbolicLink() ||
      info.size !== entry.size
    ) {
      throw new Error(`Backup file is missing or has changed: ${entry.path}`);
    }

    const actual = await hashFile(absolute);

    if (
      actual.size !== entry.size ||
      actual.sha256 !== entry.sha256
    ) {
      throw new Error(`Backup integrity check failed: ${entry.path}`);
    }

    declared.add(entry.path);
    totalBytes += entry.size;

    if (totalBytes > MAX_BACKUP_BYTES) {
      throw new Error("Backup exceeds the maximum supported size.");
    }
  }

  if (totalBytes !== manifest.totalBytes) {
    throw new Error("Backup total size does not match its manifest.");
  }

  const actualFiles = await collectBackupFiles(realRoot);
  const expectedFiles = new Set(["backup.json", ...declared]);

  if (
    actualFiles.length !== expectedFiles.size ||
    actualFiles.some(file => !expectedFiles.has(file))
  ) {
    throw new Error("Backup contains missing or unexpected files.");
  }

  return {
    ok: true,
    moduleId: manifest.moduleId,
    appVersion: manifest.appVersion,
    createdAt: manifest.createdAt,
    fileCount: manifest.entries.length,
    totalBytes,
    directory: root,
    entries: manifest.entries,
  };
}

export function createStudioModuleBackupManager({
  appVersion,
  videoStorageRoot,
  musicVaultFile,
} = {}) {
  if (typeof appVersion !== "string" || !appVersion.trim()) {
    throw new Error("Module backup manager requires an app version.");
  }

  const sessions = new Map();
  const restoreSessions = new Map();

  async function beginBackup(moduleId, parentDirectory, ownerId) {
    if (!MODULE_IDS.has(moduleId)) {
      throw new Error("Unknown studio module.");
    }

    if (
      typeof parentDirectory !== "string" ||
      !parentDirectory.trim() ||
      !Number.isSafeInteger(ownerId)
    ) {
      throw new Error("Invalid module backup request.");
    }

    if (sessions.size >= 4) {
      throw new Error("Too many active module backup sessions.");
    }

    const parent = await realpath(parentDirectory);
    const parentInfo = await lstat(parent);

    if (!parentInfo.isDirectory() || parentInfo.isSymbolicLink()) {
      throw new Error("The backup destination must be a regular directory.");
    }

    const token = randomUUID();
    const staging = await mkdtemp(
      path.join(parent, `.katz-studio-${moduleId}-backup-`),
    );

    const session = {
      token,
      moduleId,
      ownerId,
      parent,
      staging,
      entries: [],
      paths: new Set(),
      totalBytes: 0,
    };

    sessions.set(token, session);

    try {
      if (moduleId === "video") {
        const videoDestination = path.join(
          staging,
          "native",
          "video-studio",
        );

        session.entries.push(
          ...await copyNativeDirectory(
            videoStorageRoot,
            videoDestination,
            staging,
          ),
        );
      }

      if (moduleId === "music" && musicVaultFile) {
        try {
          const info = await lstat(musicVaultFile);

          if (!info.isFile() || info.isSymbolicLink()) {
            throw new Error("Music vault backup source is not a regular file.");
          }

          if (info.size > 1024 * 1024) {
            throw new Error("Music vault file exceeds its expected size.");
          }

          const destination = path.join(
            staging,
            "native",
            "music-vault.v1.json",
          );

          await mkdir(path.dirname(destination), {
            recursive: true,
            mode: 0o700,
          });

          await copyFile(musicVaultFile, destination);

          session.entries.push(
            await recordFile(staging, "native/music-vault.v1.json"),
          );
        } catch (error) {
          if (error?.code !== "ENOENT") throw error;
        }
      }

      for (const entry of session.entries) {
        session.paths.add(entry.path);
        session.totalBytes += entry.size;
      }

      return {
        ok: true,
        token,
        moduleId,
        nativeFileCount: session.entries.length,
        nativeBytes: session.totalBytes,
      };
    } catch (error) {
      sessions.delete(token);
      await rm(staging, { recursive: true, force: true });
      throw error;
    }
  }

  function requireSession(token, ownerId) {
    const session = sessions.get(token);

    if (
      !session ||
      session.ownerId !== ownerId
    ) {
      throw new Error("Module backup session is invalid or expired.");
    }

    return session;
  }

  async function writeBrowserEntry(token, relativePath, contents, ownerId) {
    const session = requireSession(token, ownerId);

    if (
      relativePath !== "browser/localStorage.json" &&
      !(
        relativePath.startsWith("browser/indexeddb/") &&
        isSafeBackupRelativePath(relativePath)
      )
    ) {
      throw new Error("Only approved browser storage backup paths are allowed.");
    }

    if (
      typeof contents !== "string" ||
      Buffer.byteLength(contents, "utf8") > MAX_BROWSER_ENTRY_BYTES
    ) {
      throw new Error("Browser storage backup entry is invalid or too large.");
    }

    if (session.paths.has(relativePath)) {
      throw new Error(`Duplicate backup entry: ${relativePath}`);
    }

    const bytes = Buffer.from(contents, "utf8");
    const nextTotal = session.totalBytes + bytes.byteLength;

    if (
      nextTotal > MAX_BACKUP_BYTES ||
      session.entries.length >= MAX_BACKUP_ENTRIES
    ) {
      throw new Error("Module backup exceeds its supported size or file count.");
    }

    const destination = path.resolve(
      session.staging,
      ...relativePath.split("/"),
    );

    if (!isInside(session.staging, destination)) {
      throw new Error("Browser backup path escaped its staging directory.");
    }

    await mkdir(path.dirname(destination), {
      recursive: true,
      mode: 0o700,
    });

    await writeFile(destination, bytes, {
      flag: "wx",
      mode: 0o600,
    });

    const record = {
      path: relativePath,
      size: bytes.byteLength,
      sha256: sha256(bytes),
    };

    session.entries.push(record);
    session.paths.add(relativePath);
    session.totalBytes = nextTotal;

    return { ok: true, size: record.size, sha256: record.sha256 };
  }

  async function finalizeBackup(token, ownerId) {
    const session = requireSession(token, ownerId);

    if (!session.paths.has("browser/localStorage.json")) {
      throw new Error("The browser localStorage snapshot is missing.");
    }

    const manifest = {
      format: "katz-studio-module-backup",
      schemaVersion: 1,
      moduleId: session.moduleId,
      appVersion,
      createdAt: new Date().toISOString(),
      totalBytes: session.totalBytes,
      entries: [...session.entries].sort((a, b) =>
        a.path.localeCompare(b.path)
      ),
    };

    const manifestPath = path.join(session.staging, "backup.json");

    await writeFile(
      manifestPath,
      JSON.stringify(manifest, null, 2),
      { flag: "wx", mode: 0o600 },
    );

    const verified = await inspectStudioModuleBackup(session.staging);

    const timestamp = new Date()
      .toISOString()
      .replace(/[:.]/g, "-");

    let destination = path.join(
      session.parent,
      `KatZ-Studio-${session.moduleId}-${timestamp}.katzbackup`,
    );

    if (await stat(destination).then(() => true).catch(() => false)) {
      destination = path.join(
        session.parent,
        `KatZ-Studio-${session.moduleId}-${timestamp}-${randomUUID().slice(0, 8)}.katzbackup`,
      );
    }

    await rename(session.staging, destination);

    if (session.restoreToken) {
      const restoreSession = restoreSessions.get(session.restoreToken);
      if (restoreSession) {
        restoreSession.rollbackDirectory = destination;
      }
    }

    sessions.delete(token);

    return {
      ok: true,
      moduleId: verified.moduleId,
      directoryName: path.basename(destination),
      directoryPath: destination,
      fileCount: verified.fileCount,
      totalBytes: verified.totalBytes,
      verified: true,
    };
  }

  async function abortBackup(token, ownerId) {
    const session = requireSession(token, ownerId);
    sessions.delete(token);
    await rm(session.staging, { recursive: true, force: true });
    return { ok: true };
  }

  function requireRestoreSession(token, ownerId) {
    const session = restoreSessions.get(token);

    if (!session || session.ownerId !== ownerId) {
      throw new Error("Module restore session is invalid or expired.");
    }

    return session;
  }

  async function openRestore(moduleId, directory, ownerId) {
    if (!MODULE_IDS.has(moduleId)) {
      throw new Error("Unknown studio module.");
    }

    if (
      typeof directory !== "string" ||
      !directory.trim() ||
      !Number.isSafeInteger(ownerId)
    ) {
      throw new Error("Invalid module restore request.");
    }

    if (restoreSessions.size >= 4) {
      throw new Error("Too many active module restore sessions.");
    }

    const verified = await inspectStudioModuleBackup(directory);

    if (verified.moduleId !== moduleId) {
      throw new Error(
        `This backup belongs to ${verified.moduleId}, not ${moduleId}.`,
      );
    }

    const token = randomUUID();

    restoreSessions.set(token, {
      token,
      moduleId,
      ownerId,
      directory: await realpath(directory),
      verified,
      rollbackDirectory: null,
    });

    return {
      ok: true,
      token,
      moduleId,
      appVersion: verified.appVersion,
      createdAt: verified.createdAt,
      fileCount: verified.fileCount,
      totalBytes: verified.totalBytes,
      browserEntries: verified.entries
        .filter(entry => entry.path.startsWith("browser/"))
        .map(entry => entry.path)
        .sort(),
      nativeEntries: verified.entries
        .filter(entry => entry.path.startsWith("native/"))
        .map(entry => entry.path)
        .sort(),
    };
  }

  async function readRestoreEntry(token, relativePath, ownerId) {
    const session = requireRestoreSession(token, ownerId);

    if (
      typeof relativePath !== "string" ||
      !relativePath.startsWith("browser/") ||
      !isSafeBackupRelativePath(relativePath)
    ) {
      throw new Error("Only browser storage entries can be read through this operation.");
    }

    const declared = session.verified.entries.find(
      entry => entry.path === relativePath,
    );

    if (!declared) {
      throw new Error("The requested file is not declared in this backup.");
    }

    if (declared.size > MAX_BROWSER_ENTRY_BYTES) {
      throw new Error("The selected browser backup entry is too large.");
    }

    const absolute = path.resolve(
      session.directory,
      ...relativePath.split("/"),
    );

    if (!isInside(session.directory, absolute)) {
      throw new Error("Restore path escaped its backup directory.");
    }

    const info = await lstat(absolute);

    if (!info.isFile() || info.isSymbolicLink() || info.size !== declared.size) {
      throw new Error(`Backup file is missing or has changed: ${relativePath}`);
    }

    const digest = await hashFile(absolute);

    if (digest.sha256 !== declared.sha256) {
      throw new Error(`Backup integrity check failed: ${relativePath}`);
    }

    return {
      path: relativePath,
      contents: await readFile(absolute, "utf8"),
      size: declared.size,
      sha256: declared.sha256,
    };
  }

  async function beginRestoreRollback(token, ownerId) {
    const session = requireRestoreSession(token, ownerId);

    // Keep the automatic pre-restore backup beside the selected backup.
    const started = await beginBackup(
      session.moduleId,
      path.dirname(session.directory),
      ownerId,
    );

    const backupSession = sessions.get(started.token);
    if (!backupSession) {
      throw new Error("Could not link the pre-restore backup to its restore session.");
    }

    backupSession.restoreToken = token;
    return started;
  }

  async function activateRollback(token, ownerId) {
    const session = requireRestoreSession(token, ownerId);

    if (!session.rollbackDirectory) {
      throw new Error("A verified pre-restore backup is not available.");
    }

    const verified = await inspectStudioModuleBackup(
      session.rollbackDirectory,
    );

    if (verified.moduleId !== session.moduleId) {
      throw new Error("The pre-restore backup belongs to a different module.");
    }

    session.directory = await realpath(session.rollbackDirectory);
    session.verified = verified;

    return {
      ok: true,
      moduleId: verified.moduleId,
      createdAt: verified.createdAt,
      fileCount: verified.fileCount,
      totalBytes: verified.totalBytes,
      browserEntries: verified.entries
        .filter(entry => entry.path.startsWith("browser/"))
        .map(entry => entry.path)
        .sort(),
      nativeEntries: verified.entries
        .filter(entry => entry.path.startsWith("native/"))
        .map(entry => entry.path)
        .sort(),
    };
  }

  async function applyNativeRestore(
    token,
    ownerId,
    restoreMusicVault,
  ) {
    const session = requireRestoreSession(token, ownerId);

    // Re-check all backup files immediately before applying native data.
    await inspectStudioModuleBackup(session.directory);

    if (session.moduleId === "video") {
      if (
        typeof videoStorageRoot !== "string" ||
        !path.isAbsolute(videoStorageRoot)
      ) {
        throw new Error("Video storage root is unavailable.");
      }

      const parent = path.dirname(videoStorageRoot);
      await mkdir(parent, { recursive: true, mode: 0o700 });

      const sourceRoot = path.join(
        session.directory,
        "native",
        "video-studio",
      );

      const stageRoot = path.join(
        parent,
        `.katz-video-stage-${randomUUID()}`,
      );

      const stageVideo = path.join(stageRoot, "video-studio");
      const previousRoot = path.join(
        parent,
        `.katz-video-before-restore-${randomUUID()}`,
      );

      await mkdir(stageVideo, { recursive: true, mode: 0o700 });

      let movedCurrent = false;
      let installedNew = false;

      try {
        const sourceInfo = await lstat(sourceRoot).catch(error => {
          if (error?.code === "ENOENT") return null;
          throw error;
        });

        if (sourceInfo) {
          if (!sourceInfo.isDirectory() || sourceInfo.isSymbolicLink()) {
            throw new Error("Video backup storage root is unsafe.");
          }

          async function copyTree(source, destination, relative = "") {
            const entries = await readdir(source, { withFileTypes: true });

            for (const entry of entries) {
              const sourcePath = path.join(source, entry.name);
              const destinationPath = path.join(destination, entry.name);
              const nextRelative = relative
                ? `${relative}/${entry.name}`
                : entry.name;
              const info = await lstat(sourcePath);

              if (info.isSymbolicLink()) {
                throw new Error(
                  `Video backup contains a symbolic link: ${nextRelative}`,
                );
              }

              if (info.isDirectory()) {
                await mkdir(destinationPath, {
                  recursive: true,
                  mode: 0o700,
                });
                await copyTree(sourcePath, destinationPath, nextRelative);
              } else if (info.isFile()) {
                await copyFile(sourcePath, destinationPath);
              } else {
                throw new Error(
                  `Video backup contains an unsupported entry: ${nextRelative}`,
                );
              }
            }
          }

          await copyTree(sourceRoot, stageVideo);
        }

        const actualFiles = await collectBackupFiles(stageVideo);
        const expectedFiles = session.verified.entries
          .filter(entry => entry.path.startsWith("native/video-studio/"))
          .map(entry => entry.path.slice("native/video-studio/".length))
          .sort();

        actualFiles.sort();

        if (
          actualFiles.length !== expectedFiles.length ||
          actualFiles.some((file, index) => file !== expectedFiles[index])
        ) {
          throw new Error("Staged Video files do not match the backup manifest.");
        }

        for (const relativePath of expectedFiles) {
          const expected = session.verified.entries.find(
            entry => entry.path === `native/video-studio/${relativePath}`,
          );
          const actual = await hashFile(
            path.join(stageVideo, ...relativePath.split("/")),
          );

          if (
            !expected ||
            actual.size !== expected.size ||
            actual.sha256 !== expected.sha256
          ) {
            throw new Error(
              `Staged Video file integrity check failed: ${relativePath}`,
            );
          }
        }

        const currentInfo = await lstat(videoStorageRoot).catch(error => {
          if (error?.code === "ENOENT") return null;
          throw error;
        });

        if (currentInfo) {
          if (!currentInfo.isDirectory() || currentInfo.isSymbolicLink()) {
            throw new Error("Current Video storage root is unsafe.");
          }

          await rename(videoStorageRoot, previousRoot);
          movedCurrent = true;
        }

        try {
          await rename(stageVideo, videoStorageRoot);
          installedNew = true;
        } catch (error) {
          if (movedCurrent) {
            await rename(previousRoot, videoStorageRoot);
            movedCurrent = false;
          }
          throw error;
        }

        // A separately verified pre-restore .katzbackup already exists.
        if (movedCurrent) {
          await rm(previousRoot, { recursive: true, force: true });
          movedCurrent = false;
        }

        return {
          ok: true,
          moduleId: "video",
          restoredFiles: expectedFiles.length,
        };
      } catch (error) {
        if (movedCurrent && !installedNew) {
          await rename(previousRoot, videoStorageRoot).catch(() => undefined);
        }
        throw error;
      } finally {
        await rm(stageRoot, { recursive: true, force: true });
      }
    }

    if (session.moduleId === "music") {
      const vaultEntry = session.verified.entries.find(
        entry => entry.path === "native/music-vault.v1.json",
      );

      if (!vaultEntry) {
        return {
          ok: true,
          moduleId: "music",
          vaultRestored: false,
        };
      }

      if (typeof restoreMusicVault !== "function") {
        throw new Error("The native Music vault restore service is unavailable.");
      }

      const vaultPath = path.join(
        session.directory,
        "native",
        "music-vault.v1.json",
      );

      const info = await lstat(vaultPath);

      if (!info.isFile() || info.isSymbolicLink()) {
        throw new Error("Music vault backup file is unsafe.");
      }

      const digest = await hashFile(vaultPath);

      if (
        digest.size !== vaultEntry.size ||
        digest.sha256 !== vaultEntry.sha256
      ) {
        throw new Error("Music vault backup integrity check failed.");
      }

      const status = await restoreMusicVault(vaultPath);

      return {
        ok: true,
        moduleId: "music",
        vaultRestored: true,
        vaultStatus: status,
      };
    }

    return {
      ok: true,
      moduleId: session.moduleId,
      nativeFilesRestored: 0,
    };
  }

  async function finishRestore(token, ownerId) {
    requireRestoreSession(token, ownerId);
    restoreSessions.delete(token);
    return { ok: true };
  }

  async function abortRestore(token, ownerId) {
    requireRestoreSession(token, ownerId);
    restoreSessions.delete(token);
    return { ok: true };
  }

  return Object.freeze({
    beginBackup,
    writeBrowserEntry,
    finalizeBackup,
    abortBackup,
    openRestore,
    readRestoreEntry,
    beginRestoreRollback,
    activateRollback,
    applyNativeRestore,
    finishRestore,
    abortRestore,
  });
}
