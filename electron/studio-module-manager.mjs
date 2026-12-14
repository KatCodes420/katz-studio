import {
  createHash,
  randomUUID,
} from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { unzipSync } from "fflate";
import { inspectStudioModuleBackup } from "./studio-module-backup.mjs";

const MODULES = Object.freeze({
  animating: "2D Animation",
  video: "Video",
  music: "Music",
});

const MAX_ARCHIVE_BYTES = 16 * 1024 * 1024;
const MAX_ARCHIVE_ENTRIES = 128;
const MAX_FILE_BYTES = 32 * 1024 * 1024;
const MAX_TOTAL_BYTES = 128 * 1024 * 1024;

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

function safeAssetPath(value) {
  if (
    typeof value !== "string" ||
    !value ||
    value.includes("\\") ||
    value.includes("\0") ||
    value.startsWith("/") ||
    path.posix.isAbsolute(value) ||
    !value.startsWith("assets/")
  ) {
    return false;
  }

  const parts = value.split("/");

  return (
    parts.length >= 2 &&
    parts.every(part =>
      part !== "." &&
      part !== ".." &&
      /^[A-Za-z0-9_.-]+$/.test(part)
    ) &&
    path.posix.normalize(value) === value
  );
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

function inspectZipDirectory(archive) {
  const bytes = Buffer.from(archive);

  if (
    bytes.length < 22 ||
    bytes.length > MAX_ARCHIVE_BYTES
  ) {
    throw new Error("Module archive has an invalid size.");
  }

  const minimumOffset = Math.max(0, bytes.length - 22 - 0xffff);
  let endOffset = -1;

  for (let offset = bytes.length - 22; offset >= minimumOffset; offset--) {
    if (
      bytes.readUInt32LE(offset) === 0x06054b50 &&
      offset + 22 + bytes.readUInt16LE(offset + 20) === bytes.length
    ) {
      endOffset = offset;
      break;
    }
  }

  if (endOffset < 0) {
    throw new Error("Module archive has no valid ZIP directory.");
  }

  const diskNumber = bytes.readUInt16LE(endOffset + 4);
  const centralDisk = bytes.readUInt16LE(endOffset + 6);
  const diskEntries = bytes.readUInt16LE(endOffset + 8);
  const entryCount = bytes.readUInt16LE(endOffset + 10);
  const directorySize = bytes.readUInt32LE(endOffset + 12);
  const directoryOffset = bytes.readUInt32LE(endOffset + 16);

  if (
    diskNumber !== 0 ||
    centralDisk !== 0 ||
    diskEntries !== entryCount ||
    entryCount < 1 ||
    entryCount > MAX_ARCHIVE_ENTRIES ||
    directoryOffset + directorySize !== endOffset ||
    entryCount === 0xffff ||
    directorySize === 0xffffffff ||
    directoryOffset === 0xffffffff
  ) {
    throw new Error("Module archive uses an unsupported ZIP layout.");
  }

  const names = new Set();
  const records = [];
  let totalUncompressed = 0;
  let cursor = directoryOffset;

  for (let index = 0; index < entryCount; index++) {
    if (
      cursor + 46 > endOffset ||
      bytes.readUInt32LE(cursor) !== 0x02014b50
    ) {
      throw new Error("Module archive has a malformed ZIP entry.");
    }

    const flags = bytes.readUInt16LE(cursor + 8);
    const method = bytes.readUInt16LE(cursor + 10);
    const compressedSize = bytes.readUInt32LE(cursor + 20);
    const uncompressedSize = bytes.readUInt32LE(cursor + 24);
    const nameLength = bytes.readUInt16LE(cursor + 28);
    const extraLength = bytes.readUInt16LE(cursor + 30);
    const commentLength = bytes.readUInt16LE(cursor + 32);
    const diskStart = bytes.readUInt16LE(cursor + 34);
    const externalAttributes = bytes.readUInt32LE(cursor + 38);

    const next = cursor + 46 + nameLength + extraLength + commentLength;

    if (
      next > endOffset ||
      diskStart !== 0 ||
      (flags & 0x0001) !== 0 ||
      (method !== 0 && method !== 8) ||
      compressedSize === 0xffffffff ||
      uncompressedSize === 0xffffffff ||
      uncompressedSize > MAX_FILE_BYTES
    ) {
      throw new Error("Module archive contains an unsupported ZIP entry.");
    }

    const nameBytes = bytes.subarray(cursor + 46, cursor + 46 + nameLength);
    const name = nameBytes.toString("utf8");

    if (!Buffer.from(name, "utf8").equals(nameBytes)) {
      throw new Error("Module archive contains an invalid filename.");
    }

    if (
      name !== "module.json" &&
      !safeAssetPath(name)
    ) {
      throw new Error(`Unsafe module archive path: ${name}`);
    }

    const unixMode = externalAttributes >>> 16;
    const fileType = unixMode & 0o170000;

    if (fileType !== 0 && fileType !== 0o100000) {
      throw new Error("Module archives cannot contain directories or special files.");
    }

    if (names.has(name)) {
      throw new Error(`Duplicate module archive entry: ${name}`);
    }

    names.add(name);
    totalUncompressed += uncompressedSize;

    if (totalUncompressed > MAX_TOTAL_BYTES) {
      throw new Error("Module archive exceeds the expanded-size limit.");
    }

    records.push({
      name,
      compressedSize,
      uncompressedSize,
    });

    cursor = next;
  }

  if (cursor !== endOffset) {
    throw new Error("Module archive ZIP directory has trailing data.");
  }

  return records;
}

export function inspectStudioModuleArchive(archive, appVersion) {
  const bytes = Buffer.from(archive);
  const zipRecords = inspectZipDirectory(bytes);
  const unpacked = unzipSync(bytes);
  const unpackedNames = Object.keys(unpacked);

  if (unpackedNames.length !== zipRecords.length) {
    throw new Error("Module archive entry count does not match its directory.");
  }

  const zipRecordMap = new Map(zipRecords.map(record => [record.name, record]));

  for (const name of unpackedNames) {
    if (!zipRecordMap.has(name)) {
      throw new Error(`Unexpected module archive entry: ${name}`);
    }

    if (unpacked[name].byteLength !== zipRecordMap.get(name).uncompressedSize) {
      throw new Error(`Module archive size mismatch: ${name}`);
    }
  }

  const manifestBytes = unpacked["module.json"];

  if (!manifestBytes) {
    throw new Error("Module archive is missing module.json.");
  }

  let manifest;
  try {
    manifest = JSON.parse(Buffer.from(manifestBytes).toString("utf8"));
  } catch {
    throw new Error("Module archive contains an invalid module manifest.");
  }

  if (
    !manifest ||
    typeof manifest !== "object" ||
    Array.isArray(manifest) ||
    manifest.schemaVersion !== 1 ||
    manifest.integrity !== "sha256" ||
    !Object.hasOwn(MODULES, manifest.moduleId) ||
    manifest.displayName !== MODULES[manifest.moduleId] ||
    manifest.requiredAppVersion !== appVersion ||
    !Array.isArray(manifest.files) ||
    manifest.files.length < 1 ||
    manifest.files.length > MAX_ARCHIVE_ENTRIES - 1
  ) {
    throw new Error("Module manifest is invalid or incompatible with this app version.");
  }

  if (
    !safeAssetPath(manifest.entry) ||
    !manifest.entry.endsWith(".js")
  ) {
    throw new Error("Module manifest contains an invalid entry point.");
  }

  const declared = new Set();
  let totalBytes = 0;
  const verifiedFiles = [];

  for (const record of manifest.files) {
    if (
      !record ||
      typeof record !== "object" ||
      !safeAssetPath(record.path) ||
      declared.has(record.path) ||
      !Number.isSafeInteger(record.size) ||
      record.size < 0 ||
      typeof record.sha256 !== "string" ||
      !/^[a-f0-9]{64}$/.test(record.sha256)
    ) {
      throw new Error("Module manifest contains an invalid file record.");
    }

    const payload = unpacked[record.path];

    if (!payload) {
      throw new Error(`Module archive is missing ${record.path}.`);
    }

    if (
      payload.byteLength !== record.size ||
      sha256(payload) !== record.sha256
    ) {
      throw new Error(`Module file integrity check failed: ${record.path}`);
    }

    declared.add(record.path);
    totalBytes += record.size;

    if (totalBytes > MAX_TOTAL_BYTES) {
      throw new Error("Module payload exceeds the expanded-size limit.");
    }

    verifiedFiles.push({
      path: record.path,
      size: record.size,
      sha256: record.sha256,
    });
  }

  if (
    !declared.has(manifest.entry) ||
    totalBytes !== manifest.totalBytes ||
    unpackedNames.length !== declared.size + 1 ||
    unpackedNames.some(name => name !== "module.json" && !declared.has(name))
  ) {
    throw new Error("Module manifest and archive contents do not match.");
  }

  return {
    moduleId: manifest.moduleId,
    displayName: manifest.displayName,
    appVersion,
    entry: manifest.entry,
    files: verifiedFiles,
    totalBytes,
    archiveSha256: sha256(bytes),
  };
}

export function createStudioModuleManager({ modulesRoot, appVersion }) {
  if (
    typeof modulesRoot !== "string" ||
    !modulesRoot.trim() ||
    typeof appVersion !== "string" ||
    !appVersion.trim()
  ) {
    throw new Error("Module manager requires a storage directory and app version.");
  }

  const root = path.resolve(modulesRoot);

  function markerPath(moduleId) {
    return path.join(root, moduleId, "installed.json");
  }

  function readInstalled(moduleId) {
    if (!Object.hasOwn(MODULES, moduleId)) return null;

    const marker = markerPath(moduleId);
    if (!existsSync(marker)) return null;

    const markerStat = lstatSync(marker);
    if (!markerStat.isFile() || markerStat.isSymbolicLink()) {
      throw new Error(`Module installation metadata is unsafe: ${moduleId}`);
    }

    const record = JSON.parse(readFileSync(marker, "utf8"));

    if (
      record.schemaVersion !== 1 ||
      record.moduleId !== moduleId ||
      record.displayName !== MODULES[moduleId] ||
      record.appVersion !== appVersion ||
      typeof record.version !== "string" ||
      !/^[0-9]+\.[0-9]+\.[0-9]+(?:-[A-Za-z0-9.-]+)?$/.test(record.version) ||
      typeof record.installedAt !== "string" ||
      !Number.isFinite(Date.parse(record.installedAt)) ||
      !safeAssetPath(record.entry) ||
      !Array.isArray(record.files) ||
      typeof record.archiveSha256 !== "string"
    ) {
      throw new Error(`Module installation metadata is invalid: ${moduleId}`);
    }

    const versionRoot = path.join(root, moduleId, record.version);

    if (!isInside(root, versionRoot) || !existsSync(versionRoot)) {
      throw new Error(`Module installation directory is missing: ${moduleId}`);
    }

    return { ...record, versionRoot };
  }

  function verifyInstalled(record) {
    if (!record) return false;

    const declared = new Set(record.files.map(file => file.path));

    if (!declared.has(record.entry)) return false;

    let totalBytes = 0;

    for (const file of record.files) {
      if (
        !safeAssetPath(file.path) ||
        !Number.isSafeInteger(file.size) ||
        typeof file.sha256 !== "string" ||
        !/^[a-f0-9]{64}$/.test(file.sha256)
      ) {
        return false;
      }

      const absolute = path.resolve(record.versionRoot, ...file.path.split("/"));

      if (!isInside(record.versionRoot, absolute) || !existsSync(absolute)) {
        return false;
      }

      const stat = lstatSync(absolute);

      if (!stat.isFile() || stat.isSymbolicLink() || stat.size !== file.size) {
        return false;
      }

      if (sha256(readFileSync(absolute)) !== file.sha256) {
        return false;
      }

      totalBytes += file.size;
    }

    return totalBytes === record.totalBytes;
  }

  function getStatus() {
    const modules = [{
      id: "drawing",
      displayName: "Drawing",
      installed: true,
      healthy: true,
      removable: false,
      source: "core",
      entryUrl: null,
    }];

    for (const [moduleId, displayName] of Object.entries(MODULES)) {
      const record = readInstalled(moduleId);
      const healthy = verifyInstalled(record);

      modules.push({
        id: moduleId,
        displayName,
        installed: Boolean(record),
        healthy,
        removable: Boolean(record && healthy),
        source: record ? "external" : "not-installed",
        version: record?.version ?? null,
        // Preserve Vite's canonical /assets/ URL. Relative imports from
        // this module must resolve to the same core chunks as the main app.
        entryUrl: healthy
          ? `/${record.entry}`
          : null,
        styleUrls: healthy
          ? record.files
              .filter(file => file.path.endsWith(".css"))
              .map(file => `/${file.path}`)
          : [],
      });
    }

    return { ok: true, appVersion, modules };
  }

  function installFromArchive(archivePath) {
    if (typeof archivePath !== "string" || !archivePath.trim()) {
      throw new Error("A module package path is required.");
    }

    const sourcePath = path.resolve(archivePath);
    const sourceStat = lstatSync(sourcePath);

    if (
      !sourceStat.isFile() ||
      sourceStat.isSymbolicLink() ||
      sourceStat.size > MAX_ARCHIVE_BYTES
    ) {
      throw new Error("The selected module package is not a valid regular file.");
    }

    const verified = inspectStudioModuleArchive(
      readFileSync(sourcePath),
      appVersion,
    );

    mkdirSync(root, { recursive: true, mode: 0o700 });

    const moduleRoot = path.join(root, verified.moduleId);
    const marker = markerPath(verified.moduleId);

    if (existsSync(marker)) {
      const existing = readInstalled(verified.moduleId);

      if (
        existing.archiveSha256 === verified.archiveSha256 &&
        verifyInstalled(existing)
      ) {
        return {
          ok: true,
          changed: false,
          moduleId: verified.moduleId,
          displayName: verified.displayName,
        };
      }

      throw new Error(
        "This module already has an installation. Updating or replacing it is not enabled yet.",
      );
    }

    const versionRoot = path.join(moduleRoot, appVersion);

    if (existsSync(versionRoot)) {
      throw new Error("An incomplete module installation already occupies this version directory.");
    }

    const stagingRoot = path.join(
      root,
      `.staging-${verified.moduleId}-${randomUUID()}`,
    );

    mkdirSync(stagingRoot, { recursive: false, mode: 0o700 });

    try {
      const archive = unzipSync(readFileSync(sourcePath));

      for (const file of verified.files) {
        const destination = path.resolve(
          stagingRoot,
          ...file.path.split("/"),
        );

        if (!isInside(stagingRoot, destination)) {
          throw new Error("Module extraction path escaped its staging directory.");
        }

        mkdirSync(path.dirname(destination), {
          recursive: true,
          mode: 0o700,
        });

        writeFileSync(destination, archive[file.path], {
          flag: "wx",
          mode: 0o600,
        });
      }

      writeFileSync(
        path.join(stagingRoot, "module.json"),
        archive["module.json"],
        { flag: "wx", mode: 0o600 },
      );

      mkdirSync(moduleRoot, { recursive: true, mode: 0o700 });
      renameSync(stagingRoot, versionRoot);

      const installedRecord = {
        schemaVersion: 1,
        moduleId: verified.moduleId,
        displayName: verified.displayName,
        appVersion,
        version: appVersion,
        entry: verified.entry,
        files: verified.files,
        totalBytes: verified.totalBytes,
        archiveSha256: verified.archiveSha256,
        installedAt: new Date().toISOString(),
      };

      const temporaryMarker = path.join(
        moduleRoot,
        `.installed-${randomUUID()}.tmp`,
      );

      try {
        writeFileSync(
          temporaryMarker,
          JSON.stringify(installedRecord, null, 2),
          { flag: "wx", mode: 0o600 },
        );

        renameSync(temporaryMarker, marker);
      } catch (error) {
        rmSync(temporaryMarker, { force: true });
        throw error;
      }

      const installed = readInstalled(verified.moduleId);

      if (!verifyInstalled(installed)) {
        throw new Error("Installed module failed its post-install integrity check.");
      }

      return {
        ok: true,
        changed: true,
        moduleId: verified.moduleId,
        displayName: verified.displayName,
        entryUrl: `/modules/${verified.moduleId}/${verified.entry}`,
      };
    } catch (error) {
      rmSync(stagingRoot, { recursive: true, force: true });
      throw error;
    }
  }

  async function uninstallWithBackup(moduleId, backupDirectory) {
    if (!Object.hasOwn(MODULES, moduleId)) {
      throw new Error("Drawing is part of the core application and cannot be uninstalled.");
    }

    const record = readInstalled(moduleId);

    if (!record) {
      throw new Error("This optional module is not installed.");
    }

    if (!verifyInstalled(record)) {
      throw new Error(
        "The installed module failed integrity checks. Repair it before uninstalling.",
      );
    }

    // The backup verifier checks every declared file, size and SHA-256 digest.
    const backup = await inspectStudioModuleBackup(backupDirectory);

    if (backup.moduleId !== moduleId) {
      throw new Error(
        `The selected backup belongs to ${backup.moduleId}, not ${moduleId}.`,
      );
    }

    if (backup.appVersion !== appVersion) {
      throw new Error("The selected backup was created by a different app version.");
    }

    if (
      !backup.entries.some(entry =>
        entry.path === "browser/localStorage.json"
      )
    ) {
      throw new Error("The selected backup has no browser-storage snapshot.");
    }

    const installedTime = Date.parse(record.installedAt);
    const backupTime = Date.parse(backup.createdAt);

    if (
      !Number.isFinite(installedTime) ||
      !Number.isFinite(backupTime) ||
      backupTime < installedTime
    ) {
      throw new Error(
        "A verified backup created after this module was installed is required.",
      );
    }

    const realManagerRoot = realpathSync(root);
    const realBackupRoot = realpathSync(backup.directory);

    if (
      realBackupRoot === realManagerRoot ||
      isInside(realManagerRoot, realBackupRoot)
    ) {
      throw new Error(
        "The backup must be outside the managed module installation directory.",
      );
    }

    const moduleRoot = path.join(root, moduleId);
    const moduleRootInfo = lstatSync(moduleRoot);

    if (!moduleRootInfo.isDirectory() || moduleRootInfo.isSymbolicLink()) {
      throw new Error("The module installation directory is unsafe.");
    }

    const realModuleRoot = realpathSync(moduleRoot);

    if (!isInside(realManagerRoot, realModuleRoot)) {
      throw new Error("The module installation directory escaped its managed root.");
    }

    // Do not recursively remove unexpected sibling content. The manager owns
    // exactly the installation marker and the version directory.
    const expectedChildren = ["installed.json", record.version].sort();
    const actualChildren = readdirSync(moduleRoot).sort();

    if (
      actualChildren.length !== expectedChildren.length ||
      actualChildren.some((name, index) => name !== expectedChildren[index])
    ) {
      throw new Error(
        "The module directory contains unexpected files. Nothing was removed.",
      );
    }

    const marker = markerPath(moduleId);
    const markerInfo = lstatSync(marker);
    const versionInfo = lstatSync(record.versionRoot);

    if (
      !markerInfo.isFile() ||
      markerInfo.isSymbolicLink() ||
      !versionInfo.isDirectory() ||
      versionInfo.isSymbolicLink()
    ) {
      throw new Error("The module installation contains unsafe filesystem entries.");
    }

    const realVersionRoot = realpathSync(record.versionRoot);

    if (!isInside(realModuleRoot, realVersionRoot)) {
      throw new Error("The module version directory escaped its installation root.");
    }

    // Atomically take the managed installation out of service, then delete
    // only that quarantined code directory. Project storage is elsewhere.
    const quarantine = path.join(
      realManagerRoot,
      `.uninstall-${moduleId}-${randomUUID()}`,
    );

    renameSync(moduleRoot, quarantine);

    let cleanupPending = false;
    try {
      rmSync(quarantine, { recursive: true, force: false });
    } catch (error) {
      cleanupPending = true;
      console.error(
        `[KatZ Modules] ${moduleId} was disabled, but code cleanup is pending:`,
        error,
      );
    }

    return {
      ok: true,
      changed: true,
      moduleId,
      displayName: MODULES[moduleId],
      backupDirectory: realBackupRoot,
      backupCreatedAt: backup.createdAt,
      cleanupPending,
    };
  }

  function resolveModuleAsset(moduleId, relativePath) {
    if (!Object.hasOwn(MODULES, moduleId) || !safeAssetPath(relativePath)) {
      return null;
    }

    const record = readInstalled(moduleId);

    // Never serve any part of a module whose installed files fail
    // integrity verification.
    if (
      !record ||
      !verifyInstalled(record) ||
      !record.files.some(file => file.path === relativePath)
    ) {
      return null;
    }

    const absolute = path.resolve(
      record.versionRoot,
      ...relativePath.split("/"),
    );

    if (!isInside(record.versionRoot, absolute) || !existsSync(absolute)) {
      return null;
    }

    const stat = lstatSync(absolute);

    if (!stat.isFile() || stat.isSymbolicLink()) {
      return null;
    }

    const realRoot = realpathSync(record.versionRoot);
    const realFile = realpathSync(absolute);

    if (!isInside(realRoot, realFile)) {
      return null;
    }

    return absolute;
  }

  function resolveInstalledModuleAsset(relativePath) {
    if (!safeAssetPath(relativePath)) return null;

    for (const moduleId of Object.keys(MODULES)) {
      const record = readInstalled(moduleId);

      if (
        !record ||
        !verifyInstalled(record) ||
        !record.files.some(file => file.path === relativePath)
      ) {
        continue;
      }

      const resolved = resolveModuleAsset(moduleId, relativePath);
      if (resolved) return resolved;
    }

    return null;
  }

  return Object.freeze({
    getStatus,
    installFromArchive,
    uninstallWithBackup,
    resolveModuleAsset,
    resolveInstalledModuleAsset,
  });
}
