const assert = require("node:assert/strict");
const fs = require("node:fs");

const studio = fs.readFileSync("src/components/MusicStudio.tsx", "utf8");
const worklet = fs.readFileSync("public/vst3-audio-processor.js", "utf8");
const manager = fs.readFileSync("electron/vst3-manager.mjs", "utf8");
const main = fs.readFileSync("electron/main.mjs", "utf8");
const preload = fs.readFileSync("electron/preload.cjs", "utf8");
const types = fs.readFileSync("src/electron.d.ts", "utf8");
const nativeBridge = fs.readFileSync(
  "native/vst3-host/src/audio-bridge.hpp", "utf8"
);
const nativeServer = fs.readFileSync("native/vst3-host/src/server.cpp", "utf8");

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
  assert.match(manager, /frames > maxBlock/);
});

test("VST3 audio IPC remains restricted to the trusted renderer", () => {
  assert.match(main, /ipcMain\.handle\("katz:vst3:audio", \(event, left, right, transport, events\) => \{\s*assertTrustedVst3Sender\(event\)/);
});

test("Music Studio schedules transport using the unswung step timeline", () => {
  assert.match(studio, /type: "transport",\s*time: nextTime,\s*step: songStep/);
  assert.match(studio, /tempo: bpmRef\.current/);
  assert.match(studio, /timeSigNumerator: 4/);
  assert.match(studio, /timeSigDenominator: 4/);
  assert.match(studio, /playing: false/);
});

test("The worklet attaches a frame-aligned transport snapshot to each block", () => {
  assert.match(worklet, /pendingTransportEvents = \[\]/);
  assert.match(worklet, /transportAtFrame\(frame\)/);
  assert.match(worklet, /transport: this\.transportAtFrame\(this\.captureBlockStartFrame\)/);
  assert.match(worklet, /projectTimeSamples: frame/);
});

test("Transport crosses the renderer, preload and trusted IPC boundary", () => {
  assert.match(studio, /data\.left, data\.right, data\.transport, data\.events/);
  assert.match(preload, /"katz:vst3:audio", left, right, transport, events/);
  assert.match(main, /\(event, left, right, transport, events\)/);
  assert.match(main, /processVst3AudioBlock\(left, right, transport, events\)/);
  assert.match(main, /assertTrustedVst3Sender\(event\)/);
  assert.match(types, /processAudioBlock:[\s\S]*?transport: Vst3TransportContext/);
});

test("Electron validates and writes the versioned transport packet", () => {
  assert.match(manager, /Invalid VST3 transport context/);
  assert.match(manager, /writeUInt32LE\(0x33565a4b, 0\)/);
  assert.match(manager, /writeUInt32LE\(2, 4\)/);
  assert.match(manager, /writeBigUInt64LE\(BigInt\(transport\.projectTimeSamples\), 20\)/);
  assert.match(manager, /writeDoubleLE\(transport\.projectTimeMusic, 28\)/);
  assert.match(manager, /writeDoubleLE\(transport\.barPositionMusic, 36\)/);
});

test("Native host validates the packet and populates VST3 ProcessContext", () => {
  assert.match(nativeBridge, /AudioPacketMagic = 0x33565A4B/);
  assert.match(nativeBridge, /packetVersion != AudioPacketVersion/);
  assert.match(nativeBridge, /AudioPacketVersion = 2/);
  assert.match(nativeBridge, /std::isfinite\(projectTimeMusic\)/);
  assert.match(nativeBridge, /Steinberg::Vst::ProcessContext processContext/);
  assert.match(nativeBridge, /ProcessContext::kProjectTimeMusicValid/);
  assert.match(nativeBridge, /ProcessContext::kBarPositionValid/);
  assert.match(nativeBridge, /ProcessContext::kTempoValid/);
  assert.match(nativeBridge, /ProcessContext::kTimeSigValid/);
  assert.match(nativeBridge, /data\.processContext = &processContext/);
});

test("VST3 parameter automation uses sample-offset parameter queues", () => {
  assert.match(worklet, /type === "parameterAutomation"/);
  assert.match(worklet, /type: "parameter"/);
  assert.match(manager, /event\?\.type === "parameter"/);
  assert.match(manager, /eventBytes\.writeUInt32LE\(isParameter \? event\.id : event\.pitch, offset \+ 8\)/);
  assert.match(nativeBridge, /eventType == 2/);
  assert.match(nativeBridge, /queue->addPoint\(change\.sampleOffset, change\.value/);
});

test("Electron and native host accept both bounded worklet event queues", () => {
  assert.match(manager, /eventsValue\.length > 2048/);
  assert.match(worklet, /pendingMidiEvents\.length >= 1024/);
  assert.match(worklet, /pendingParameterEvents\.length >= 1024/);
  assert.match(nativeBridge, /MaxEvents = 2048/);
  assert.match(nativeBridge, /MaxMidiEvents = 1024/);
  assert.match(nativeBridge, /MaxParameterQueues = 2048/);
  assert.match(nativeBridge, /eventCount > MaxEvents/);
  assert.match(nativeBridge, /MaxEvents \* 16/);
  assert.match(nativeBridge, /EventList inputEvents\(MaxMidiEvents\)/);
  assert.match(
    nativeBridge,
    /ParameterChanges blockParameterChanges\(MaxParameterQueues\)/,
  );
});


test("Offline host is separate from the live instance and restores the current plugin state", () => {
  assert.match(manager, /const offlineHosts = new Map\(\)/);
  assert.match(manager, /sendLine\(liveHost, "saveState"\)/);
  assert.match(manager, /\[liveHost\.pluginPath, "--offline", String\(sampleRate\)\]/);
  assert.match(manager, /result\.offline !== true/);
  assert.match(manager, /loadState \$\{savedState\.component\} \$\{savedState\.controller\}/);
  assert.match(manager, /result\.classId !== liveHost\.classId/);
});

test("Offline audio blocks honor the negotiated native block size", () => {
  assert.match(manager, /const maxBlock = Number\.isInteger\(entry\.maxBlock\) \? entry\.maxBlock : 512/);
  assert.match(manager, /frames > maxBlock/);
  assert.match(manager, /processVst3OfflineAudioBlock/);
  assert.match(manager, /offlineHosts\.get\(sessionId\)/);
});

test("Offline VST3 IPC is restricted to the trusted renderer", () => {
  assert.match(main, /katz:vst3:offline:start[\s\S]*?assertTrustedVst3Sender\(event\)/);
  assert.match(main, /katz:vst3:offline:audio[\s\S]*?assertTrustedVst3Sender\(event\)/);
  assert.match(main, /katz:vst3:offline:stop[\s\S]*?assertTrustedVst3Sender\(event\)/);
  assert.match(preload, /beginOfflineRender:[\s\S]*?katz:vst3:offline:start/);
  assert.match(preload, /processOfflineAudioBlock:[\s\S]*?katz:vst3:offline:audio/);
  assert.match(preload, /endOfflineRender:[\s\S]*?katz:vst3:offline:stop/);
});

test("Offline rendering sends instrument MIDI and sample-offset parameter automation", () => {
  assert.match(studio, /event: \{ type: "parameter", id: parameterId, value \}/);
  assert.match(studio, /event: \{\s*type: "noteOn"/);
  assert.match(studio, /event: \{\s*type: "noteOff"/);
  assert.match(studio, /sampleOffset: scheduled\.sample - blockStart/);
});

test("Native plugin processing happens before render-tail trimming", () => {
  const processingIndex = studio.indexOf("await processOfflineVst3Buffer(");
  const peakIndex = studio.indexOf("let peak = 0;", processingIndex);
  assert.ok(processingIndex >= 0, "offline plugin processing is present");
  assert.ok(peakIndex > processingIndex, "tail trimming follows plugin processing");
});


test("App shutdown closes offline sessions even after the live host exits", () => {
  assert.match(manager, /offlineSessions: offlineHosts\.size/);
  assert.match(main, /vst3Status\.running \|\| vst3Status\.offlineSessions > 0/);
  assert.match(manager, /await Promise\.all\(entries\.map\(entry => stopHostEntry\(entry\)\)\)/);
  assert.match(types, /offlineSessions: number/);
});

test("Offline Linux hosting skips X11 and retains the stdin command fallback", () => {
  assert.match(
    nativeServer,
    /if \(processMode != Steinberg::Vst::kOffline\) \{\s*if \(const char\* displayName = std::getenv\("DISPLAY"\)\)/,
  );
  assert.match(
    nativeServer,
    /else \{\s*std::string fallbackLine;\s*while \(!shouldStop && std::getline\(std::cin, fallbackLine\)\)/,
  );
});

console.log(`\n${passed} VST3 audio integration tests passed; 0 failed.`);
