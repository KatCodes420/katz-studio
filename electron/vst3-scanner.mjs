import { readdir, realpath, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export function getDefaultVst3SearchPaths(
  platform = process.platform,
  home = os.homedir(),
  env = process.env,
) {
  const paths = [];
  const add = value => {
    if (typeof value === "string" && value.trim()) paths.push(value);
  };

  if (platform === "win32") {
    const common = env.CommonProgramFiles ||
      env.COMMONPROGRAMFILES ||
      path.win32.join(env.ProgramFiles || "C:\\Program Files", "Common Files");
    add(path.win32.join(common, "VST3"));

    const x86 = env["ProgramFiles(x86)"];
    if (x86) add(path.win32.join(x86, "Common Files", "VST3"));
  } else if (platform === "darwin") {
    add("/Library/Audio/Plug-Ins/VST3");
    add(path.join(home, "Library", "Audio", "Plug-Ins", "VST3"));
  } else if (platform === "linux") {
    add("/usr/lib/vst3");
    add("/usr/local/lib/vst3");
    add(path.join(home, ".vst3"));
  }

  return [...new Set(paths)];
}

async function discoverBundles(searchPaths, options = {}) {
  const maxDepth = options.maxDepth ?? 5;
  const maxDirectories = options.maxDirectories ?? 8000;
  const maxBundles = options.maxBundles ?? 500;
  const caseInsensitive = options.caseInsensitive ?? process.platform === "win32";

  const bundlePaths = [];
  const errors = [];
  const visited = new Set();
  const found = new Set();
  let directoryCount = 0;
  let stopped = false;

  const keyFor = value => caseInsensitive ? value.toLowerCase() : value;
  const addError = (itemPath, reason) => {
    errors.push({
      path: itemPath,
      message: reason instanceof Error ? reason.message : String(reason),
    });
  };

  async function addBundle(candidate) {
    try {
      const info = await stat(candidate);
      if (!info.isDirectory()) {
        addError(candidate, "VST3 bundle is not a directory.");
        return;
      }

      const canonical = await realpath(candidate);
      const key = keyFor(canonical);
      if (found.has(key)) return;

      if (bundlePaths.length >= maxBundles) {
        if (!stopped) addError(candidate, `Scan limit reached (${maxBundles} bundles).`);
        stopped = true;
        return;
      }

      found.add(key);
      bundlePaths.push(canonical);
    } catch (error) {
      if (error?.code !== "ENOENT") addError(candidate, error);
    }
  }

  async function walk(directory, depth) {
    if (stopped) return;

    let canonical;
    try {
      canonical = await realpath(directory);
    } catch (error) {
      if (error?.code !== "ENOENT") addError(directory, error);
      return;
    }

    const directoryKey = keyFor(canonical);
    if (visited.has(directoryKey)) return;
    visited.add(directoryKey);

    directoryCount += 1;
    if (directoryCount > maxDirectories) {
      addError(directory, `Directory scan limit reached (${maxDirectories} directories).`);
      stopped = true;
      return;
    }

    let entries;
    try {
      entries = await readdir(canonical, { withFileTypes: true });
    } catch (error) {
      addError(canonical, error);
      return;
    }

    for (const entry of entries) {
      if (stopped) break;

      const candidate = path.join(canonical, entry.name);
      if (entry.name.toLowerCase().endsWith(".vst3")) {
        await addBundle(candidate);
        continue;
      }

      if (depth >= maxDepth || entry.name.startsWith(".")) continue;
      if (!entry.isDirectory() && !entry.isSymbolicLink()) continue;

      try {
        const info = await stat(candidate);
        if (info.isDirectory()) await walk(candidate, depth + 1);
      } catch (error) {
        if (error?.code !== "ENOENT") addError(candidate, error);
      }
    }
  }

  for (const searchPath of searchPaths) {
    if (stopped) break;
    if (typeof searchPath !== "string" || !searchPath.trim()) continue;

    if (path.extname(searchPath).toLowerCase() === ".vst3") {
      await addBundle(searchPath);
    } else {
      await walk(searchPath, 0);
    }
  }

  return { bundlePaths, errors };
}

export async function scanVst3Plugins(searchPaths, inspectBundle, options = {}) {
  if (!Array.isArray(searchPaths) || typeof inspectBundle !== "function") {
    throw new TypeError("VST3 scanning requires search paths and an inspector.");
  }

  const discovered = await discoverBundles(searchPaths, options);
  const plugins = [];
  const errors = [...discovered.errors];
  let cursor = 0;

  const inspectWorker = async () => {
    while (cursor < discovered.bundlePaths.length) {
      const bundlePath = discovered.bundlePaths[cursor++];
      try {
        const metadata = await inspectBundle(bundlePath);
        if (!metadata || metadata.ok !== true || !Array.isArray(metadata.classes)) {
          throw new Error("Native inspector returned invalid plugin metadata.");
        }

        const audioClasses = metadata.classes.filter(info =>
          info &&
          info.category === "Audio Module Class" &&
          typeof info.classId === "string" &&
          info.classId.length > 0
        );

        if (!audioClasses.length) {
          throw new Error("No VST3 audio effect or instrument class was found.");
        }

        const selected = audioClasses[0];
        const bundleName = bundlePath.split(/[\\/]/).pop() || "VST3 Plugin";
        plugins.push({
          path: bundlePath,
          name: selected.name || metadata.module || bundleName.replace(/\.vst3$/i, ""),
          vendor: selected.vendor || metadata.factoryVendor || "Unknown vendor",
          category: selected.category,
          version: selected.version || "",
          classId: selected.classId,
          module: metadata.module || "",
        });
      } catch (error) {
        errors.push({
          path: bundlePath,
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }
  };

  const concurrency = Math.max(
    1,
    Math.min(options.concurrency ?? 2, discovered.bundlePaths.length || 1),
  );
  await Promise.all(Array.from({ length: concurrency }, inspectWorker));

  plugins.sort((a, b) =>
    a.name.localeCompare(b.name) || a.path.localeCompare(b.path)
  );
  errors.sort((a, b) =>
    a.path.localeCompare(b.path) || a.message.localeCompare(b.message)
  );

  return {
    ok: true,
    scanned: discovered.bundlePaths.length,
    plugins,
    errors,
  };
}
