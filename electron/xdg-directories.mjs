import {
  constants,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  statSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

const APP_DIRECTORY = "katz-studio";
const VAULT_FILENAME = "music-vault.v1.json";

const LEGACY_SESSION_EXCLUSIONS = new Set([
  VAULT_FILENAME,
  "Cache",
  "Code Cache",
  "GPUCache",
  "DawnCache",
  "GrShaderCache",
  "ShaderCache",
  "SingletonLock",
  "SingletonCookie",
  "SingletonSocket",
]);

function resolveXdgBase(env, name, fallback) {
  const candidate = env[name];

  if (
    typeof candidate === "string" &&
    candidate.length > 0 &&
    path.isAbsolute(candidate)
  ) {
    return path.normalize(candidate);
  }

  return path.normalize(fallback);
}

export function resolveLinuxXdgDirectories({
  platform = process.platform,
  home = os.homedir(),
  env = process.env,
} = {}) {
  if (platform !== "linux") return null;

  const configHome = resolveXdgBase(
    env, "XDG_CONFIG_HOME", path.join(home, ".config")
  );
  const dataHome = resolveXdgBase(
    env, "XDG_DATA_HOME", path.join(home, ".local", "share")
  );
  const stateHome = resolveXdgBase(
    env, "XDG_STATE_HOME", path.join(home, ".local", "state")
  );
  const cacheHome = resolveXdgBase(
    env, "XDG_CACHE_HOME", path.join(home, ".cache")
  );

  const configDir = path.join(configHome, APP_DIRECTORY);
  const dataDir = path.join(dataHome, APP_DIRECTORY);
  const stateDir = path.join(stateHome, APP_DIRECTORY);
  const cacheDir = path.join(cacheHome, APP_DIRECTORY);

  return {
    configDir,
    dataDir,
    stateDir,
    cacheDir,
    sessionDataDir: path.join(dataDir, "session-data"),
    diskCacheDir: path.join(cacheDir, "chromium-disk-cache"),
    logsDir: path.join(stateDir, "logs"),
    crashDumpsDir: path.join(stateDir, "crash-dumps"),
    vaultFile: path.join(dataDir, VAULT_FILENAME),
  };
}

function isInsideDirectory(parent, candidate) {
  const relative = path.relative(
    path.resolve(parent),
    path.resolve(candidate),
  );

  return relative !== "" &&
    relative !== ".." &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative);
}

/**
 * Copy legacy Electron profile files without replacing anything already
 * present in the new session directory. The old profile is never deleted.
 */
function copyMissingProfileFiles(sourceDirectory, destinationDirectory) {
  if (!existsSync(sourceDirectory)) return;
  if (!statSync(sourceDirectory).isDirectory()) return;

  mkdirSync(destinationDirectory, { recursive: true, mode: 0o700 });

  // Prevent recursion if users intentionally configure identical XDG bases.
  const destinationTopLevel = isInsideDirectory(
    sourceDirectory,
    destinationDirectory,
  )
    ? path.relative(
        path.resolve(sourceDirectory),
        path.resolve(destinationDirectory),
      ).split(path.sep)[0]
    : null;

  function copyDirectory(source, destination, relative = "") {
    for (const entry of readdirSync(source, { withFileTypes: true })) {
      const nextRelative = path.join(relative, entry.name);

      if (!relative && LEGACY_SESSION_EXCLUSIONS.has(entry.name)) continue;

      if (
        destinationTopLevel &&
        (
          nextRelative === destinationTopLevel ||
          nextRelative.startsWith(`${destinationTopLevel}${path.sep}`)
        )
      ) {
        continue;
      }

      const sourcePath = path.join(source, entry.name);
      const destinationPath = path.join(destination, entry.name);

      if (entry.isDirectory()) {
        if (!existsSync(destinationPath)) {
          mkdirSync(destinationPath, { recursive: true, mode: 0o700 });
        } else if (!statSync(destinationPath).isDirectory()) {
          continue;
        }

        copyDirectory(sourcePath, destinationPath, nextRelative);
      } else if (entry.isFile() && !existsSync(destinationPath)) {
        try {
          copyFileSync(
            sourcePath,
            destinationPath,
            constants.COPYFILE_EXCL,
          );
        } catch (error) {
          if (error?.code !== "EEXIST") throw error;
        }
      }
      // Symlinks, sockets and transient Chromium lock files are not copied.
    }
  }

  copyDirectory(sourceDirectory, destinationDirectory);
}

function copyVaultIfMissing(legacyUserDataPath, destinationVaultPath) {
  if (!legacyUserDataPath) return;

  const source = path.join(legacyUserDataPath, VAULT_FILENAME);

  if (!existsSync(source)) return;
  if (path.resolve(source) === path.resolve(destinationVaultPath)) return;
  if (existsSync(destinationVaultPath)) return;

  try {
    copyFileSync(source, destinationVaultPath, constants.COPYFILE_EXCL);
  } catch (error) {
    if (error?.code !== "EEXIST") throw error;
  }
}

/**
 * Configure Linux XDG paths before Electron's ready event.
 *
 * Migration is intentionally copy-only: old data remains available for
 * recovery, and existing destination files are never overwritten.
 */
export function configureLinuxXdgDirectories(app, options = {}) {
  const paths = resolveLinuxXdgDirectories(options);
  if (!paths) return null;

  const legacyUserDataPath =
    options.legacyUserDataPath ?? app.getPath("userData");
  const legacySessionDataPath =
    options.legacySessionDataPath ?? app.getPath("sessionData");

  for (const directory of [
    paths.configDir,
    paths.dataDir,
    paths.stateDir,
    paths.cacheDir,
    paths.sessionDataDir,
    paths.diskCacheDir,
    paths.logsDir,
    paths.crashDumpsDir,
  ]) {
    mkdirSync(directory, { recursive: true, mode: 0o700 });
  }

  copyMissingProfileFiles(
    legacySessionDataPath,
    paths.sessionDataDir,
  );

  copyVaultIfMissing(
    legacyUserDataPath,
    paths.vaultFile,
  );

  // userData is for application configuration. The Electron session profile
  // is separate because it contains persistent localStorage and IndexedDB.
  app.setPath("userData", paths.configDir);
  app.setPath("sessionData", paths.sessionDataDir);
  app.setPath("logs", paths.logsDir);
  app.setPath("crashDumps", paths.crashDumpsDir);

  // Electron's sessionData also contains durable browser storage. Keep that
  // profile in XDG data, but put Chromium's regenerable HTTP disk cache in
  // XDG cache.
  if (!app.commandLine.hasSwitch("disk-cache-dir")) {
    app.commandLine.appendSwitch("disk-cache-dir", paths.diskCacheDir);
  }

  return paths;
}
