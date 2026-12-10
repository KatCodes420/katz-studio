const assert = require("node:assert/strict");
const fs = require("node:fs");

const studio = fs.readFileSync("src/components/MusicStudio.tsx", "utf8");
const worklet = fs.readFileSync("public/vst3-audio-processor.js", "utf8");
const manager = fs.readFileSync("electron/vst3-manager.mjs", "utf8");
const main = fs.readFileSync("electron/main.mjs", "utf8");

let passed = 0;
function test(name, callback) {
  callback();
  passed += 1;
  console.log(`PASS ${passed}: ${name}`);
}

test("Worklet stores processed blocks using their sequence IDs", () => {
  assert.match(worklet, /pendingProcessed = new Map/);
  assert.match(worklet, /data\.id < this\.nextOutputId/);
  assert.match(worklet, /this\.storePendingBlock\(\s*this\.pendingProcessed/);
});

test("Worklet holds a local dry fallback for every captured block", () => {
  assert.match(worklet, /left: left\.slice\(\), right: right\.slice\(\)/);
  assert.match(worklet, /this\.pendingDry = new Map/);
});

test("Output selection happens only at 512-frame block boundaries", () => {
  assert.match(worklet, /if \(this\.outputOffset === 0\)/);
  assert.match(worklet, /this\.outputOffset === 512/);
  assert.match(worklet, /this\.nextOutputId \+= 1/);
  assert.doesNotMatch(worklet, /outputQueue\.shift/);
});

test("Both processed and fallback queues are bounded", () => {
  assert.match(worklet, /KATZ_VST3_MAX_PENDING_BLOCKS = 4/);
  assert.match(worklet, /storePendingBlock\(queue, id, block\)/);
});

test("VST3 failures are surfaced to the Music Studio UI", () => {
  assert.match(studio, /onProcessingError\?: \(message: string\) => void/);
  assert.match(studio, /reportProcessingFailure\(error\)/);
  assert.match(studio, /dry audio fallback is active/);
  assert.equal(
    (studio.match(/await connectVst3Processor\([^\n]*setAudioError\);/g) || []).length,
    4,
  );
});

test("Failed IPC processing returns the original block as a safe fallback", () => {
  assert.match(studio, /\.catch\(error => \{\s*reportProcessingFailure\(error\);\s*sendBack\(data\.left, data\.right\);/);
});

test("The worklet remains inserted between the mixer input and output", () => {
  assert.match(studio, /nodes\.vst3Input\.connect\(worklet\)/);
  assert.match(studio, /worklet\.connect\(nodes\.vst3Output\)/);
});

test("Electron still applies a bounded native audio request queue", () => {
  assert.match(manager, /entry\.audioQueue\.length \+ \(entry\.audioInFlight \? 1 : 0\) >= 4/);
  assert.match(manager, /frames > 512/);
});

test("VST3 audio IPC remains restricted to the trusted renderer", () => {
  assert.match(main, /ipcMain\.handle\("katz:vst3:audio", \(event, left, right, events\) => \{\s*assertTrustedVst3Sender\(event\)/);
});

console.log(`\n${passed} VST3 audio integration tests passed; 0 failed.`);
