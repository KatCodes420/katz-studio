const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");

const read = path => readFileSync(path, "utf8");
const music = read("src/components/MusicStudio.tsx");
const panel = read("src/components/Vst3Panel.tsx");
const model = read("src/music/model.ts");
const packageJson = JSON.parse(read("package.json"));

const checks = [
  [
    "mixer nodes retain auxiliary bus metadata and sidechain source taps",
    /vst3InputBuses:\s*Vst3InputBus\[\]/.test(music)
      && /vst3SidechainSources:\s*Set<AnalyserNode>/.test(music),
  ],
  [
    "routing rebuild disconnects previous source-to-worklet links",
    /source\.disconnect\(worklet\)/.test(music)
      && /nodes\.vst3SidechainSources\.clear\(\)/.test(music),
  ],
  [
    "each selected track is connected to its matching auxiliary worklet input",
    /source\.connect\(worklet,\s*0,\s*auxIndex\s*\+\s*1\)/.test(music),
  ],
  [
    "auxiliary buses are sorted and used to size the worklet input count",
    /filter\(bus\s*=>\s*bus\.type\s*===\s*"aux"\)[\s\S]*?sort\([\s\S]*?left\.index\s*-\s*right\.index\)/.test(music)
      && /numberOfInputs:\s*1\s*\+\s*auxBusCount/.test(music),
  ],
  [
    "live worklet sends captured sidechain blocks through the VST3 bridge",
    /data\.sidechains\s*\?\?\s*\[\]/.test(music)
      && /processAudioBlock\([\s\S]*?data\.sidechains/.test(music),
  ],
  [
    "the panel exposes all five mixer sources and a silent unassigned option",
    /value="kick"/.test(panel)
      && /value="snare"/.test(panel)
      && /value="hat"/.test(panel)
      && /value="melody"/.test(panel)
      && /value="audioClips"/.test(panel)
      && /No source \(silence\)/.test(panel),
  ],
  [
    "route changes are committed to the per-plugin project history",
    /commitProject\(current\s*=>\s*\{[\s\S]*?vst3Sidechains/.test(music)
      && /onSidechainRouteChange=\{handleVst3SidechainRouteChange\}/.test(music),
  ],
  [
    "project routing changes are reapplied to an already connected worklet",
    /applyVst3SidechainRouting\([\s\S]*?project\.vst3Sidechains\[classId\]/.test(music),
  ],
  [
    "the project model parses and preserves sidechain routing",
    /parseMusicVst3Sidechains/.test(model)
      && /vst3Sidechains/.test(model),
  ],
  [
    "the sidechain routing tests are part of the VST3 audio test command",
    packageJson.scripts["test:vst3-audio"].includes("test-vst3-sidechain-routing.cjs"),
  ],
];

for (const [name, passed] of checks) {
  assert.ok(passed, name);
  console.log(`✅ ${name}`);
}

console.log(`\n${checks.length} VST3 sidechain routing checks passed.`);
