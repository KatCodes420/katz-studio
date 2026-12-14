import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { strToU8, strFromU8, unzipSync, zipSync } from "fflate";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distRoot = path.join(root, "dist");
const packageJson = JSON.parse(
  fs.readFileSync(path.join(root, "package.json"), "utf8"),
);
const manifestCandidates = [
  path.join(distRoot, ".vite", "manifest.json"),
  path.join(distRoot, "manifest.json"),
];
const manifestPath = manifestCandidates.find(file => fs.existsSync(file));

if (!manifestPath) {
  throw new Error(
    "Vite build manifest not found. Run npm run build before packaging modules.",
  );
}

const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
const definitions = [
  {
    id: "animating",
    label: "2D Animation",
    entryKey: "src/components/AnimationStudio.tsx",
  },
  {
    id: "video",
    label: "Video",
    entryKey: "src/components/VideoStudio.tsx",
  },
  {
    id: "music",
    label: "Music",
    entryKey: "src/components/MusicStudio.tsx",
  },
];

const sha256 = bytes =>
  crypto.createHash("sha256").update(bytes).digest("hex");

const formatBytes = bytes => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
};

function resolveDistFile(relativePath) {
  if (
    typeof relativePath !== "string" ||
    !relativePath ||
    relativePath.includes("\\") ||
    path.posix.isAbsolute(relativePath)
  ) {
    throw new Error(`Unsafe build manifest path: ${relativePath}`);
  }

  const normalized = path.posix.normalize(relativePath);
  if (
    normalized === "." ||
    normalized === ".." ||
    normalized.startsWith("../")
  ) {
    throw new Error(`Build manifest path escapes dist: ${relativePath}`);
  }

  const absolute = path.resolve(distRoot, ...normalized.split("/"));
  const prefix = `${distRoot}${path.sep}`;

  if (!absolute.startsWith(prefix)) {
    throw new Error(`Build manifest path escapes dist: ${relativePath}`);
  }

  if (!fs.existsSync(absolute) || !fs.statSync(absolute).isFile()) {
    throw new Error(`Build output is missing: ${relativePath}`);
  }

  return absolute;
}

function recordFiles(record) {
  return [
    record.file,
    ...(Array.isArray(record.css) ? record.css : []),
    ...(Array.isArray(record.assets) ? record.assets : []),
  ].filter(Boolean);
}

function collectGraph(entryKey, includeDynamicImports) {
  const visited = new Set();
  const files = new Set();

  function visit(key) {
    if (visited.has(key)) return;

    const record = manifest[key];
    if (!record) {
      throw new Error(`Vite manifest reference is missing: ${key}`);
    }

    visited.add(key);

    for (const file of recordFiles(record)) {
      files.add(file);
    }

    // Vite can list index.html as a back-reference from lazy chunks.
    // Keep the core entry as a boundary so one module cannot pull in
    // every other lazy-loaded studio.
    for (const dependency of record.imports ?? []) {
      if (dependency !== coreEntry) {
        visit(dependency);
      }
    }

    if (includeDynamicImports) {
      for (const dependency of record.dynamicImports ?? []) {
        if (dependency !== coreEntry) {
          visit(dependency);
        }
      }
    }
  }

  visit(entryKey);
  return { visited, files };
}

const coreEntry = manifest["index.html"]
  ? "index.html"
  : Object.entries(manifest).find(([, record]) =>
      record.isEntry && !record.isDynamicEntry
    )?.[0];

if (!coreEntry) {
  throw new Error("Could not identify the core application entry in Vite manifest.");
}

// Core gets its static import graph only. Dynamic studio imports remain optional.
const coreGraph = collectGraph(coreEntry, false);
const coreFiles = coreGraph.files;

const moduleGraphs = new Map();
const fileOwners = new Map();

for (const definition of definitions) {
  if (!manifest[definition.entryKey]) {
    throw new Error(
      `Vite manifest is missing ${definition.label} entry: ${definition.entryKey}`,
    );
  }

  const graph = collectGraph(definition.entryKey, true);
  moduleGraphs.set(definition.id, graph);

  for (const file of graph.files) {
    const owners = fileOwners.get(file) ?? new Set();
    owners.add(definition.id);
    fileOwners.set(file, owners);
  }
}

// Some emitted assets (notably worker bundles) can be standalone
// manifest records rather than explicit imports. Associate those assets
// with the optional module whose JS/CSS actually references the filename.
for (const record of Object.values(manifest)) {
  for (const orphanPath of recordFiles(record)) {
    if (coreFiles.has(orphanPath) || fileOwners.has(orphanPath)) {
      continue;
    }

    const basename = path.posix.basename(orphanPath);
    const matchingModuleIds = [];

    for (const definition of definitions) {
      const graph = moduleGraphs.get(definition.id);
      const isReferenced = [...graph.files].some(file => {
        if (!/\.(?:js|css)$/i.test(file)) return false;
        const contents = fs.readFileSync(resolveDistFile(file), "utf8");
        return contents.includes(basename);
      });

      if (isReferenced) {
        graph.files.add(orphanPath);
        matchingModuleIds.push(definition.id);
      }
    }

    if (matchingModuleIds.length > 0) {
      for (const moduleId of matchingModuleIds) {
        const owners = fileOwners.get(orphanPath) ?? new Set();
        owners.add(moduleId);
        fileOwners.set(orphanPath, owners);
      }

      console.log(
        `Detected standalone asset ${orphanPath} referenced by: ` +
        matchingModuleIds.join(", "),
      );
    }
  }
}

// Files owned exclusively by one optional module are removed from the
// desktop core distribution. Shared runtime chunks remain in the core app.
const exclusiveModuleFiles = new Set(
  [...fileOwners.entries()]
    .filter(([file, owners]) => !coreFiles.has(file) && owners.size === 1)
    .map(([file]) => file),
);

const desktopDistRoot = path.join(root, "desktop-dist");
const desktopDistMarker = path.join(
  desktopDistRoot,
  "katz-studio-desktop-build.json",
);

if (fs.existsSync(desktopDistRoot)) {
  const stat = fs.lstatSync(desktopDistRoot);

  if (!stat.isDirectory() || stat.isSymbolicLink()) {
    throw new Error("Refusing to replace an unsafe desktop-dist path.");
  }

  if (!fs.existsSync(desktopDistMarker)) {
    throw new Error(
      "Refusing to replace desktop-dist because it is not marked as generated by KatZ Studio.",
    );
  }

  let previousMarker;
  try {
    previousMarker = JSON.parse(fs.readFileSync(desktopDistMarker, "utf8"));
  } catch {
    throw new Error("Existing desktop-dist generation marker is invalid.");
  }

  if (
    previousMarker.schemaVersion !== 1 ||
    previousMarker.generatedBy !== "scripts/package-studio-modules.mjs"
  ) {
    throw new Error("Existing desktop-dist marker does not match this builder.");
  }

  fs.rmSync(desktopDistRoot, { recursive: true, force: false });
}

fs.mkdirSync(desktopDistRoot, { recursive: false });

function copyCoreDistribution(sourceDirectory, relativeDirectory = "") {
  for (const entry of fs.readdirSync(sourceDirectory, { withFileTypes: true })) {
    const relativePath = relativeDirectory
      ? `${relativeDirectory}/${entry.name}`
      : entry.name;
    const sourcePath = path.join(sourceDirectory, entry.name);
    const destinationPath = path.join(desktopDistRoot, ...relativePath.split("/"));

    if (entry.isSymbolicLink()) {
      throw new Error(`Refusing to package a symbolic link from dist: ${relativePath}`);
    }

    if (entry.isDirectory()) {
      fs.mkdirSync(destinationPath, { recursive: true });
      copyCoreDistribution(sourcePath, relativePath);
      continue;
    }

    if (!entry.isFile()) {
      throw new Error(`Unsupported build output entry: ${relativePath}`);
    }

    if (exclusiveModuleFiles.has(relativePath)) continue;

    fs.mkdirSync(path.dirname(destinationPath), { recursive: true });
    fs.copyFileSync(sourcePath, destinationPath);
  }
}

copyCoreDistribution(distRoot);

fs.writeFileSync(
  path.join(desktopDistRoot, "studio-modules.optional-assets.json"),
  JSON.stringify({
    schemaVersion: 1,
    assets: [...exclusiveModuleFiles].sort(),
  }, null, 2),
  { flag: "wx" },
);

fs.writeFileSync(
  desktopDistMarker,
  JSON.stringify({
    schemaVersion: 1,
    generatedBy: "scripts/package-studio-modules.mjs",
    generatedAt: new Date().toISOString(),
    appVersion: packageJson.version,
  }, null, 2),
  { flag: "wx" },
);

for (const coreFile of coreFiles) {
  if (!fs.existsSync(path.join(desktopDistRoot, ...coreFile.split("/")))) {
    throw new Error(`Core desktop distribution is missing a required asset: ${coreFile}`);
  }
}

for (const optionalFile of exclusiveModuleFiles) {
  if (fs.existsSync(path.join(desktopDistRoot, ...optionalFile.split("/")))) {
    throw new Error(`Optional module asset leaked into desktop core: ${optionalFile}`);
  }
}

console.log(
  `PASS: Created pruned desktop core at ${path.relative(root, desktopDistRoot)}.`,
);
console.log(
  `  ${coreFiles.size} core graph files retained; ` +
  `${exclusiveModuleFiles.size} exclusive optional assets omitted.`,
);

const outputDirectory = path.join(root, "release", "studio-modules");
fs.mkdirSync(outputDirectory, { recursive: true });

console.log("KatZ Studio optional module package builder");
console.log(`Vite manifest: ${path.relative(root, manifestPath)}`);
console.log(`Core static files retained by the base application: ${coreFiles.size}`);
console.log("");

for (const definition of definitions) {
  const graph = moduleGraphs.get(definition.id);
  const entryRecord = manifest[definition.entryKey];

  // Shared chunks remain in the core package. This moves only files used
  // exclusively by one optional studio module.
  const moduleFiles = [...graph.files]
    .filter(file =>
      !coreFiles.has(file) &&
      fileOwners.get(file)?.size === 1
    )
    .sort();

  if (!moduleFiles.includes(entryRecord.file)) {
    throw new Error(
      `${definition.label} entry was incorrectly classified as a shared core file.`,
    );
  }

  if (!moduleFiles.some(file => file.endsWith(".css"))) {
    console.warn(
      `WARNING: ${definition.label} has no exclusive CSS file in its manifest graph.`,
    );
  }

  const zipEntries = {};
  const fileRecords = [];
  let totalBytes = 0;

  for (const relativePath of moduleFiles) {
    const absolute = resolveDistFile(relativePath);
    const bytes = fs.readFileSync(absolute);
    const hash = sha256(bytes);

    zipEntries[relativePath] = new Uint8Array(bytes);
    totalBytes += bytes.byteLength;

    fileRecords.push({
      path: relativePath,
      size: bytes.byteLength,
      sha256: hash,
    });
  }

  const moduleManifest = {
    schemaVersion: 1,
    moduleId: definition.id,
    displayName: definition.label,
    requiredAppVersion: packageJson.version,
    entry: entryRecord.file,
    files: fileRecords,
    totalBytes,
    integrity: "sha256",
  };

  zipEntries["module.json"] = strToU8(
    JSON.stringify(moduleManifest, null, 2),
  );

  const archive = zipSync(zipEntries, { level: 6 });
  const archiveHash = sha256(archive);
  const filename =
    `${definition.id}-${packageJson.version}-${archiveHash.slice(0, 10)}.katzmodule`;
  const destination = path.join(outputDirectory, filename);

  // Verify the exact archive bytes before writing the package.
  const unpacked = unzipSync(archive);
  const unpackedManifestText = unpacked["module.json"];
  assert.ok(unpackedManifestText, "Package is missing module.json");

  const unpackedManifest = JSON.parse(strFromU8(unpackedManifestText));
  assert.equal(unpackedManifest.moduleId, definition.id);
  assert.equal(unpackedManifest.requiredAppVersion, packageJson.version);
  assert.equal(unpackedManifest.entry, entryRecord.file);

  for (const file of fileRecords) {
    const payload = unpacked[file.path];
    assert.ok(payload, `Package is missing ${file.path}`);
    assert.equal(payload.byteLength, file.size);
    assert.equal(sha256(payload), file.sha256);
  }

  if (fs.existsSync(destination)) {
    const existing = fs.readFileSync(destination);
    if (sha256(existing) !== archiveHash) {
      throw new Error(
        `Refusing to overwrite a different existing package: ${destination}`,
      );
    }
    console.log(`UNCHANGED ${filename}`);
  } else {
    fs.writeFileSync(destination, archive, { flag: "wx" });
    console.log(`CREATED   ${filename}`);
  }

  console.log(
    `  ${fileRecords.length} exclusive files; ` +
    `${formatBytes(totalBytes)} payload; ` +
    `${formatBytes(archive.byteLength)} package`,
  );

  for (const file of fileRecords) {
    console.log(`    ${file.path}`);
  }

  console.log("");
}

console.log("PASS: All module archives were generated and integrity-verified.");
console.log("NOTE: Shared runtime chunks remain in the core build.");
console.log("NOTE: Packages are ready to install through the Electron Module Manager.");
