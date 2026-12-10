const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = process.cwd();
const script = path.join(root, "scripts/normalize-desktop-artifacts.mjs");
const version = require("../package.json").version;

function runCase(platform, inputs, expected, shouldPass = true) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "katz-artifacts-"));
  try {
    for (const name of inputs) fs.writeFileSync(path.join(dir, name), "fixture");

    const result = spawnSync(process.execPath, [script, platform], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, KATZ_RELEASE_DIR: dir },
    });

    assert.equal(result.status === 0, shouldPass, result.stderr || result.stdout);
    if (shouldPass) {
      assert.deepEqual(fs.readdirSync(dir).sort(), expected.slice().sort());
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

runCase("linux-x64", ["KatZ Studio-0.5.0.AppImage"],
  [`KatZ.Studio-${version}.AppImage`]);

runCase("windows-x64", ["KatZ Studio Setup 0.5.0.exe", "KatZ Studio 0.5.0.exe"],
  [`KatZ.Studio.Setup.${version}.exe`, `KatZ.Studio.${version}.exe`]);

runCase("macos-intel-x64", ["KatZ Studio-0.5.0-x64.dmg"],
  [`KatZ.Studio-${version}-x64.dmg`]);

runCase("macos-apple-silicon-arm64", ["KatZ Studio-0.5.0-arm64.dmg"],
  [`KatZ.Studio-${version}-arm64.dmg`]);

runCase("windows-x64", ["only-one.exe"], [], false);

console.log("Desktop artifact filename tests passed (5 cases).");
