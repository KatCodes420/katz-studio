const assert = require("node:assert/strict");
const fs = require("node:fs");

const main = fs.readFileSync("electron/main.mjs", "utf8");
const preload = fs.readFileSync("electron/preload.cjs", "utf8");
const panel = fs.readFileSync("src/components/Vst3Panel.tsx", "utf8");
const types = fs.readFileSync("src/electron.d.ts", "utf8");
const workflow = fs.readFileSync(".github/workflows/desktop-release.yml", "utf8");
const prepare = fs.readFileSync("scripts/prepare-desktop-resources.mjs", "utf8");

const tests = [
  ["VST3 scan IPC is restricted to the trusted renderer", () => {
    assert.match(main, /ipcMain\.handle\("katz:vst3:scan"[\s\S]*?assertTrustedVst3Sender\(event\)/);
  }],
  ["Scanning uses the native inspector without replacing the active host", () => {
    assert.match(main, /return scanVst3Plugins\(extraSearchPaths\)/);
    assert.match(main, /loadVst3Host\(pluginPath\)/);
  }],
  ["Preload exposes scan and selected-path load methods", () => {
    assert.match(preload, /scanPlugins: chooseFolder => ipcRenderer\.invoke\("katz:vst3:scan"/);
    assert.match(preload, /loadPlugin: pluginPath => ipcRenderer\.invoke\("katz:vst3:load", pluginPath\)/);
  }],
  ["Renderer displays discovered metadata and individual scan errors", () => {
    assert.match(panel, /item\.name/);
    assert.match(panel, /item\.vendor/);
    assert.match(panel, /scanErrors\.map/);
    assert.match(panel, /loadPlugin\(item\.path\)/);
  }],
  ["Renderer declarations include the scan result contract", () => {
    assert.match(types, /interface Vst3ScanResult/);
    assert.match(types, /scanPlugins: \(chooseFolder\?: boolean\)/);
  }],
  ["Desktop CI builds and packaging copies both native VST3 binaries", () => {
    assert.match(workflow, /--target katz-vst3-server katz-vst3-host/);
    assert.match(prepare, /\["katz-vst3-server", "katz-vst3-host"\]/);
  }],
];

for (const [name, run] of tests) {
  run();
  process.stdout.write(`PASS: ${name}\n`);
}
process.stdout.write(`\n${tests.length} VST3 scan integration tests passed.\n`);
