const assert = require("node:assert/strict");
const fs = require("node:fs");

const studio = fs.readFileSync("src/components/MusicStudio.tsx", "utf8");
const panel = fs.readFileSync("src/components/Vst3Panel.tsx", "utf8");

let passed = 0;
function test(name, callback) {
  callback();
  passed += 1;
  console.log(`PASS ${passed}: ${name}`);
}

test("Automation selector includes active and saved VST3 parameters", () => {
  assert.match(studio, /vst3AutomationTargets/);
  assert.match(studio, /Saved VST3/);
  assert.match(studio, /VST3 · \$\{parameter\.name\}/);
  assert.match(studio, /vst3AutomationTargets\.map/);
});

test("VST3 parameter changes use the WRITE recorder and preserve identity", () => {
  assert.match(studio, /const handleVst3ParameterChange = useCallback/);
  assert.match(studio, /onParameterChange=\{handleVst3ParameterChange\}/);
  assert.match(studio, /recordAutomationForControl\(/);
  assert.match(studio, /pluginParameterName: name\.slice\(0, 128\)/);
});

test("Playback schedules only lanes belonging to the active plugin class", () => {
  assert.match(studio, /lane\.pluginClassId !== activePluginClassId/);
  assert.match(studio, /type: "parameterAutomation"/);
  assert.match(studio, /time: scheduledTime/);
  assert.match(studio, /id: parameterId/);
});

test("Plugin load and unload update the active class identity", () => {
  assert.match(studio, /activeVst3ClassIdRef\.current = loaded && classId\s*\? classId\.toLowerCase\(\)\s*:\s*null/);
  assert.match(studio, /handleVst3PluginParametersChange/);
});

test("Plugin editor parameter changes are detected from refreshed snapshots", () => {
  assert.match(panel, /onPluginParametersChange\?/);
  assert.match(panel, /onParameterChange\?/);
  assert.match(panel, /oldParameter\.normalized !== parameter\.normalized/);
  assert.match(panel, /publishParameters\(result\.parameters \?\? \[\]\)/);
});

test("Manual parameter edits publish the confirmed normalized host value", () => {
  assert.match(panel, /normalized: result\.normalized \?\? value/);
  assert.match(panel, /publishParameters\(nextParameters\)/);
});

test("Editor polling uses memoized helpers and complete effect dependencies", () => {
  assert.match(panel, /const preservePluginState = useCallback/);
  assert.match(panel, /const schedulePluginStateSave = useCallback/);
  assert.match(panel, /\}, \[plugin, refreshParameters, schedulePluginStateSave\]\);/);
});

test("Active VST3 plugin class IDs are normalized consistently", () => {
  assert.match(studio, /loaded && classId\s*\? classId\.toLowerCase\(\)/);
  assert.match(studio, /const normalizedClassId = classId\?\.toLowerCase\(\) \?\? null/);
});

test("Roadmap distinguishes live VST3 automation from offline rendering", () => {
  const roadmap = fs.readFileSync("MUSIC_STUDIO_ROADMAP.md", "utf8");
  assert.match(roadmap, /\[x\] Live VST3 parameter automation/);
  assert.match(roadmap, /\[x\] Offline VST3 rendering/);
  assert.match(roadmap, /Completed milestone — Offline VST3 rendering/);
});

console.log(`\n${passed} VST3 automation UI tests passed; 0 failed.`);
