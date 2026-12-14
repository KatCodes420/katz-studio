import {
  constants,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

export function resolveVideoStorageRoot({
  platform = process.platform,
  home = os.homedir(),
  env = process.env,
} = {}) {
  const explicitRoot = env.KATZ_STUDIO_VIDEO_STORAGE_ROOT;
  if (
    typeof explicitRoot === "string" &&
    explicitRoot.length > 0 &&
    path.isAbsolute(explicitRoot)
  ) {
    return path.normalize(explicitRoot);
  }

  if (platform !== "linux") {
    return path.join(home, ".katz-studio", "video-studio");
  }

  const candidate = env.XDG_DATA_HOME;
  const dataHome =
    typeof candidate === "string" &&
    candidate.length > 0 &&
    path.isAbsolute(candidate)
      ? path.normalize(candidate)
      : path.join(home, ".local", "share");

  return path.join(dataHome, "katz-studio", "video-studio");
}

function isInsideDirectory(parent, candidate) {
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

/**
 * Merge the former Video Studio directory into the XDG data directory.
 * Existing destination files are never overwritten, and the source is
 * intentionally retained for rollback.
 */
export function migrateLegacyVideoStorage({
  legacyRoot,
  destinationRoot,
}) {
  const source = path.resolve(legacyRoot);
  const destination = path.resolve(destinationRoot);

  if (source === destination || !existsSync(source)) return false;
  if (!lstatSync(source).isDirectory()) return false;

  mkdirSync(destination, { recursive: true, mode: 0o700 });

  const destinationTopLevel = isInsideDirectory(source, destination)
    ? path.relative(source, destination).split(path.sep)[0]
    : null;

  function copyDirectory(sourceDirectory, destinationDirectory, relative = "") {
    for (const entry of readdirSync(sourceDirectory, { withFileTypes: true })) {
      const nextRelative = path.join(relative, entry.name);

      if (
        destinationTopLevel &&
        (
          nextRelative === destinationTopLevel ||
          nextRelative.startsWith(`${destinationTopLevel}${path.sep}`)
        )
      ) {
        continue;
      }

      const sourcePath = path.join(sourceDirectory, entry.name);
      const destinationPath = path.join(destinationDirectory, entry.name);

      if (entry.isDirectory()) {
        if (!existsSync(destinationPath)) {
          mkdirSync(destinationPath, { recursive: true, mode: 0o700 });
        } else if (!lstatSync(destinationPath).isDirectory()) {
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
      // Symlinks and special files are intentionally not migrated.
    }
  }

  copyDirectory(source, destination);
  return true;
}
