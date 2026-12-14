import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";
import { unzipSync } from "fflate";
import { createStudioModuleManager } from "../electron/studio-module-manager.mjs";

const appVersion = JSON.parse(
  fs.readFileSync("package.json", "utf8"),
).version;

const distRoot = path.resolve("dist");
const manifest = JSON.parse(
  fs.readFileSync(path.join(distRoot, ".vite", "manifest.json"), "utf8"),
);

const archiveDirectory = path.resolve("release/studio-modules");
const expectedEntry = manifest["src/components/AnimationStudio.tsx"]?.file;

if (!expectedEntry) {
  throw new Error("Animation entry is missing from the current Vite manifest.");
}

let selectedArchive = null;
let selectedManifest = null;

for (const filename of fs.readdirSync(archiveDirectory)
  .filter(name => name.endsWith(".katzmodule"))
  .sort()) {
  const archive = unzipSync(
    fs.readFileSync(path.join(archiveDirectory, filename)),
  );
  const manifestBytes = archive["module.json"];
  if (!manifestBytes) continue;

  const candidate = JSON.parse(
    new TextDecoder().decode(manifestBytes),
  );

  if (
    candidate.moduleId === "animating" &&
    candidate.requiredAppVersion === appVersion &&
    candidate.entry === expectedEntry
  ) {
    selectedArchive = path.join(archiveDirectory, filename);
    selectedManifest = candidate;
    break;
  }
}

if (!selectedArchive || !selectedManifest) {
  throw new Error(
    "A current-build Animation package is missing. Run npm run modules:package.",
  );
}

const tempRoot = fs.mkdtempSync(
  path.join(os.tmpdir(), "katz-studio-module-http-"),
);

let httpServer = null;

try {
  const modulesRoot = path.join(tempRoot, "installed-modules");
  const manager = createStudioModuleManager({
    modulesRoot,
    appVersion,
  });

  manager.installFromArchive(selectedArchive);

  process.env.KATZ_API_PORT = "0";
  process.env.KATZ_WEB_ROOT = distRoot;
  process.env.KATZ_STUDIO_MODULES_ROOT = modulesRoot;
  process.env.KATZ_STUDIO_APP_VERSION = appVersion;
  process.env.HOME = path.join(tempRoot, "home");
  process.env.XDG_DATA_HOME = path.join(tempRoot, "xdg-data");
  process.env.KATZ_FFMPEG_PATH = "/bin/false";
  process.env.KATZ_FFPROBE_PATH = "/bin/false";

  fs.mkdirSync(process.env.HOME, { recursive: true });
  fs.mkdirSync(process.env.XDG_DATA_HOME, { recursive: true });

  const { server } = await import("../server/video-server.mjs");
  httpServer = server;

  if (!httpServer.listening) {
    await once(httpServer, "listening");
  }

  const address = httpServer.address();

  assert.ok(address && typeof address === "object");
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const entryPath = `/modules/animating/${selectedManifest.entry}`;
  const entryResponse = await fetch(`${baseUrl}${entryPath}`);

  assert.equal(entryResponse.status, 200);

  const servedEntry = Buffer.from(await entryResponse.arrayBuffer());
  const installedEntryPath = manager.resolveModuleAsset(
    "animating",
    selectedManifest.entry,
  );

  assert.ok(installedEntryPath);
  assert.deepEqual(
    servedEntry,
    fs.readFileSync(installedEntryPath),
  );

  console.log("PASS: Installed module JavaScript is served from external storage.");

  // The canonical /assets URL is essential: the module's relative imports
  // must reuse the exact same shared React and application chunks.
  const canonicalEntryResponse = await fetch(
    `${baseUrl}/${selectedManifest.entry}`,
  );

  assert.equal(canonicalEntryResponse.status, 200);

  const canonicalEntryBytes = Buffer.from(
    await canonicalEntryResponse.arrayBuffer(),
  );

  assert.deepEqual(canonicalEntryBytes, servedEntry);

  console.log("PASS: Canonical Vite JavaScript asset URL serves the external module.");

  const cssRecord = selectedManifest.files.find(
    file => file.path.endsWith(".css"),
  );

  assert.ok(cssRecord, "Animation package should include its stylesheet.");

  const cssPath = `/modules/animating/${cssRecord.path}`;
  const cssResponse = await fetch(`${baseUrl}${cssPath}`);

  assert.equal(cssResponse.status, 200);
  assert.match(
    cssResponse.headers.get("content-type") ?? "",
    /text\/css/,
  );

  const headResponse = await fetch(`${baseUrl}${cssPath}`, {
    method: "HEAD",
  });

  assert.equal(headResponse.status, 200);
  assert.equal(
    Number(headResponse.headers.get("content-length")),
    cssRecord.size,
  );

  console.log("PASS: Installed module CSS and HEAD requests are served.");

  const canonicalCssResponse = await fetch(
    `${baseUrl}/${cssRecord.path}`,
  );

  assert.equal(canonicalCssResponse.status, 200);

  assert.deepEqual(
    Buffer.from(await canonicalCssResponse.arrayBuffer()),
    fs.readFileSync(
      manager.resolveModuleAsset("animating", cssRecord.path),
    ),
  );

  console.log("PASS: Canonical Vite stylesheet URL serves the external module.");

  const animationEntryRecord = manifest["src/components/AnimationStudio.tsx"];
  const moduleFiles = new Set(selectedManifest.files.map(file => file.path));

  const sharedDependency = (animationEntryRecord.imports ?? [])
    .filter(key => key !== "index.html")
    .map(key => manifest[key]?.file)
    .find(file => file && !moduleFiles.has(file));

  assert.ok(
    sharedDependency,
    "Expected at least one shared runtime dependency for Animation.",
  );

  const sharedResponse = await fetch(
    `${baseUrl}/modules/animating/${sharedDependency}`,
  );

  assert.equal(sharedResponse.status, 200);

  const sharedBytes = Buffer.from(await sharedResponse.arrayBuffer());
  assert.deepEqual(
    sharedBytes,
    fs.readFileSync(path.join(distRoot, ...sharedDependency.split("/"))),
  );

  console.log("PASS: Shared runtime dependencies fall back to the core build.");

  const videoEntry = manifest["src/components/VideoStudio.tsx"]?.file;
  assert.ok(videoEntry);

  const uninstalledResponse = await fetch(
    `${baseUrl}/modules/video/${videoEntry}`,
  );

  assert.equal(uninstalledResponse.status, 404);
  console.log("PASS: An uninstalled module's bundled JavaScript is not exposed.");

  const postResponse = await fetch(
    `${baseUrl}${entryPath}`,
    { method: "POST" },
  );

  assert.equal(postResponse.status, 405);
  console.log("PASS: Module asset routes reject non-GET/HEAD methods.");

  const traversalResponse = await fetch(
    `${baseUrl}/modules/animating/assets/%2e%2e%2foutside.js`,
  );

  assert.equal(traversalResponse.status, 404);
  console.log("PASS: Encoded path traversal is rejected.");

  console.log("\nAll module HTTP integration tests passed.");
} finally {
  if (httpServer?.listening) {
    await new Promise((resolve, reject) => {
      httpServer.close(error => error ? reject(error) : resolve());
    });
  }

  fs.rmSync(tempRoot, { recursive: true, force: true });
}
