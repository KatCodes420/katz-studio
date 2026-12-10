const assert = require("node:assert/strict");
const fs = require("node:fs");

const source = fs.readFileSync("src/components/MusicStudio.tsx", "utf8");
let passed = 0;

function test(name, callback) {
  callback();
  passed += 1;
  console.log(`PASS ${passed}: ${name}`);
}

test("Music Studio imports the pure automation recording helper", () => {
  assert.match(source, /recordMusicAutomationValue.*from "\.\.\/music\/automationRecording"/);
});

test("WRITE state and mutable recording refs are registered", () => {
  assert.match(source, /const \[automationWriteArmed, setAutomationWriteArmed\] = useState\(false\)/);
  assert.match(source, /automationWriteArmedRef = useRef\(false\)/);
  assert.match(source, /selectedAutomationTargetRef = useRef\(selectedAutomationTarget\)/);
  assert.match(source, /playheadStepRef = useRef\(-1\)/);
});

test("Changing the automation target updates its live ref", () => {
  assert.match(source, /selectedAutomationTargetRef\.current = target;\s*setSelectedAutomationTarget\(target\)/);
  assert.match(source, /onChange=\{\(event\) => selectAutomationTarget\(/);
});

test("WRITE button exposes its armed state accessibly", () => {
  assert.match(source, /aria-pressed=\{automationWriteArmed\}/);
  assert.match(source, /onClick=\{toggleAutomationWrite\}/);
  assert.match(source, /ARMED · PLAY TO WRITE/);
});

test("The live scheduler records the absolute arrangement step", () => {
  assert.match(source, /playheadStepRef\.current = currentBar \* STEPS \+ currentStep/);
});

test("Stopping playback clears the live step and playing ref", () => {
  assert.match(source, /playingRef\.current = false;\s*playheadStepRef\.current = -1;\s*setPlaying\(false\)/);
});

test("Starting playback enables the recording gate", () => {
  assert.match(source, /playheadStepRef\.current = -1;\s*playingRef\.current = true;\s*setPlaying\(true\)/);
});

test("Master volume changes pass through the recorder", () => {
  assert.match(source, /recordAutomationForControl\(next, "masterVolume", masterVolume\)/);
});

test("Mixer volume and pan changes map to their matching lane", () => {
  assert.match(source, /`\$\{track\}Volume` as MusicAutomationTarget/);
  assert.match(source, /`\$\{track\}Pan` as MusicAutomationTarget/);
});

test("Synth filter cutoff changes pass through the recorder", () => {
  assert.match(source, /recordAutomationForControl\(next, "filterCutoff", patch\.filterCutoff\)/);
});

test("Recording is gated by armed state, playback, selected target and live step", () => {
  assert.match(source, /selectedAutomationTargetRef\.current !== target/);
  assert.match(source, /armed: automationWriteArmedRef\.current/);
  assert.match(source, /playing: playingRef\.current/);
  assert.match(source, /step: playheadStepRef\.current/);
});

console.log(`\n${passed} automation recording integration tests passed; 0 failed.`);
