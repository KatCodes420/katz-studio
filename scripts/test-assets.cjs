const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");
const { spawn, execFileSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function check(condition, message) {
  assert.ok(condition, message);
  console.log(`  PASS ${message}`);
}

function source(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), "utf8");
}

async function freePort() {
  const probe = net.createServer();
  await new Promise((resolve, reject) => {
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", resolve);
  });
  const port = probe.address().port;
  await new Promise((resolve) => probe.close(resolve));
  return port;
}

async function waitForServer(child, url) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    if (child.exitCode !== null) {
      throw new Error(`Media server exited early with code ${child.exitCode}.`);
    }
    try {
      const response = await fetch(`${url}/api/health`, {
        signal: AbortSignal.timeout(1000),
      });
      if (response.ok) return await response.json();
    } catch {
      // The service may still be starting.
    }
    await wait(150);
  }
  throw new Error("Media server did not become ready within 18 seconds.");
}

async function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      resolve();
    }, 2500);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
    child.kill("SIGTERM");
  });
}

async function main() {
  let tempRoot;
  let server;
  let serverLog = "";

  try {
    console.log("\n[1/5] Checking Asset Browser integration");

    const app = source("src/App.tsx");
    const browser = source("src/components/AssetBrowser.tsx");
    const browserCss = source("src/components/AssetBrowser.css");
    const commands = source("src/components/CommandCenter.tsx");

    check(app.includes('import AssetBrowser from "./components/AssetBrowser"'),
      "App imports AssetBrowser");
    check(app.includes("assetBrowserOpen") && app.includes("<AssetBrowser"),
      "App controls and renders AssetBrowser");
    check(app.includes("onOpenAssets={() => setAssetBrowserOpen(true)}"),
      "Command Center can open Asset Browser");
    check(app.includes("Open shared Asset Browser"),
      "Global Assets button is present");
    check(browser.includes('fetch("/api/media"'),
      "Browser loads the shared media registry");
    check(browser.includes('method: "POST"') &&
      browser.includes('"X-File-Type": file.type'),
      "Browser uploads using the existing media API");
    check(
      browser.includes('selectedAsset.kind === "image"') &&
      browser.includes('selectedAsset.kind === "video"') &&
      browser.includes("<audio"),
      "Image, video and audio previews are implemented"
    );
    check(
      browser.includes('["image", "Images"]') &&
      browser.includes('["audio", "Audio"]') &&
      browser.includes('["video", "Video"]'),
      "Image, audio and video filters are implemented"
    );
    check(browser.includes('onClick={() => setRefreshKey'),
      "Library refresh control is implemented");
    check(commands.includes("Open Asset Browser") &&
      commands.includes("onOpenAssets"),
      "Asset Browser is registered as a Command Center action");
    check(browserCss.includes(".asset-browser-dialog"),
      "Asset Browser styling is present");

    console.log("\n[2/5] Running production build");
    execFileSync("npm", ["run", "build"], {
      cwd: root,
      stdio: "inherit",
    });
    console.log("  PASS Production build");

    console.log("\n[3/5] Starting isolated media service");

    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "katz-assets-test-"));
    const tempHome = path.join(tempRoot, "home");
    const fixtureDir = path.join(tempRoot, "fixtures");
    fs.mkdirSync(tempHome, { recursive: true });
    fs.mkdirSync(fixtureDir, { recursive: true });

    const port = await freePort();
    const baseUrl = `http://127.0.0.1:${port}`;

    server = spawn(process.execPath, ["server/video-server.mjs"], {
      cwd: root,
      env: {
        ...process.env,
        HOME: tempHome,
        KATZ_API_PORT: String(port),
        KATZ_FFMPEG_PATH: process.env.KATZ_FFMPEG_PATH || "ffmpeg",
        KATZ_FFPROBE_PATH: process.env.KATZ_FFPROBE_PATH || "ffprobe",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });

    server.stdout.on("data", (chunk) => {
      serverLog += chunk.toString();
    });
    server.stderr.on("data", (chunk) => {
      serverLog += chunk.toString();
    });

    const health = await waitForServer(server, baseUrl);
    check(health.ok === true, "Isolated media service health check");

    console.log("\n[4/5] Generating PNG, WAV and MP4 test files");

    const imagePath = path.join(fixtureDir, "asset-test.png");
    const audioPath = path.join(fixtureDir, "asset-test.wav");
    const videoPath = path.join(fixtureDir, "asset-test.mp4");

    execFileSync("ffmpeg", [
      "-hide_banner", "-loglevel", "error",
      "-f", "lavfi", "-i", "color=c=red:s=32x32:d=0.2",
      "-frames:v", "1", "-threads", "1", "-y", imagePath,
    ], { stdio: "pipe" });

    execFileSync("ffmpeg", [
      "-hide_banner", "-loglevel", "error",
      "-f", "lavfi", "-i", "sine=frequency=440:duration=0.35",
      "-ar", "44100", "-ac", "1", "-c:a", "pcm_s16le",
      "-y", audioPath,
    ], { stdio: "pipe" });

    execFileSync("ffmpeg", [
      "-hide_banner", "-loglevel", "error",
      "-f", "lavfi", "-i", "color=c=blue:s=64x64:r=10:d=0.6",
      "-f", "lavfi", "-i", "sine=frequency=550:duration=0.6",
      "-shortest", "-c:v", "mpeg4", "-q:v", "5",
      "-c:a", "aac", "-movflags", "+faststart",
      "-y", videoPath,
    ], { stdio: "pipe" });

    const fixtures = [
      { path: imagePath, name: "asset-test.png", mime: "image/png", kind: "image" },
      { path: audioPath, name: "asset-test.wav", mime: "audio/wav", kind: "audio" },
      { path: videoPath, name: "asset-test.mp4", mime: "video/mp4", kind: "video" },
    ];

    for (const fixture of fixtures) {
      check(fs.statSync(fixture.path).size > 0,
        `Generated ${fixture.kind} fixture`);
    }

    console.log("\n[5/5] Testing upload, library, preview and range delivery");

    const uploaded = [];

    for (const fixture of fixtures) {
      const bytes = fs.readFileSync(fixture.path);
      const response = await fetch(
        `${baseUrl}/api/media?name=${encodeURIComponent(fixture.name)}`,
        {
          method: "POST",
          headers: { "X-File-Type": fixture.mime },
          body: bytes,
        }
      );

      const data = await response.json();
      check(response.status === 201,
        `Upload ${fixture.name} (${response.status})`);
      check(data.kind === fixture.kind,
        `${fixture.name} classified as ${fixture.kind}`);
      check(data.mime === fixture.mime,
        `${fixture.name} retains its MIME type`);
      check(typeof data.id === "string" && data.id.length > 0,
        `${fixture.name} receives a media ID`);
      uploaded.push({ ...fixture, asset: data, original: bytes });
    }

    const libraryResponse = await fetch(`${baseUrl}/api/media`);
    assert.equal(libraryResponse.status, 200);
    const library = await libraryResponse.json();

    check(Array.isArray(library), "Media library returns an array");
    check(uploaded.every(({ asset }) =>
      library.some((item) => item.id === asset.id)
    ), "All uploaded assets appear in the shared library");
    check(
      uploaded.every(({ asset }) =>
        library.find((item) => item.id === asset.id)?.available === true
      ),
      "All uploaded assets are marked available in the library"
    );

    for (const item of uploaded) {
      const response = await fetch(`${baseUrl}${item.asset.url}`);
      check(response.status === 200,
        `${item.name} preview endpoint responds`);
      check(
        response.headers.get("content-type").startsWith(item.mime),
        `${item.name} preview has the correct content type`
      );

      const downloaded = Buffer.from(await response.arrayBuffer());
      check(downloaded.equals(item.original),
        `${item.name} downloads byte-for-byte unchanged`);
    }

    const video = uploaded.find((item) => item.kind === "video");
    const rangeResponse = await fetch(`${baseUrl}${video.asset.url}`, {
      headers: { Range: "bytes=0-63" },
    });
    check(rangeResponse.status === 206,
      "Video preview supports HTTP byte ranges");
    check(
      (await rangeResponse.arrayBuffer()).byteLength === 64,
      "Video preview returns the requested byte range"
    );

    const mediaDir = path.join(
      tempHome, ".katz-studio", "video-studio", "media"
    );
    const storedFiles = fs.readdirSync(mediaDir)
      .filter((name) => !name.startsWith("."));
    check(storedFiles.length === 3,
      "Three uploaded files are stored in the isolated media directory");

    const missingResponse = await fetch(
      `${baseUrl}/api/media/00000000-0000-4000-8000-000000000000`
    );
    check(missingResponse.status === 404,
      "Unknown media IDs return 404");

    console.log("\nAll Asset Browser tests passed.");
  } finally {
    await stopServer(server);
    if (tempRoot) {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
    if (server && serverLog && server.exitCode !== null && server.exitCode !== 0) {
      console.log("\nMedia service log:\n" + serverLog.slice(-5000));
    }
    console.log("Temporary test media and isolated storage cleaned up.");
  }
}

main().catch((error) => {
  console.error("\nASSET TEST FAILED");
  console.error(error);
  process.exitCode = 1;
});
