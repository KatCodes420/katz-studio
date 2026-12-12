const assert = require("node:assert/strict");
const fs = require("node:fs");

const studio = fs.readFileSync("src/components/MusicStudio.tsx", "utf8");
const manager = fs.readFileSync("electron/vst3-manager.mjs", "utf8");
const types = fs.readFileSync("src/electron.d.ts", "utf8");
const packageJson = JSON.parse(fs.readFileSync("package.json", "utf8"));

const checks = [
  [
    "offline session returns native auxiliary bus metadata",
    /inputBuses:\s*entry\.inputBuses/.test(manager)
      && /inputBuses:\s*result\.inputBuses\s*\?\?\s*\[\]/.test(studio)
      && /inputBuses:\s*Vst3InputBus\[\]/.test(types),
  ],
  [
    "offline capture allocates two channels per auxiliary bus",
    /const captureChannelCount = 2 \+ auxiliaryBuses\.length \* 2/.test(studio)
      && /new OfflineAudioContext\(\s*captureChannelCount/.test(studio),
  ],
  [
    "offline capture preserves the stereo master on channels zero and one",
    /masterSplitter\.connect\(merger,\s*0,\s*0\)/.test(studio)
      && /masterSplitter\.connect\(merger,\s*1,\s*1\)/.test(studio),
  ],
  [
    "each routed source is tapped into its matching auxiliary stereo pair",
    /nodes\.channels\[track\]\.analyser\.connect\(splitter\)/.test(studio)
      && /splitter\.connect\(merger,\s*0,\s*2 \+ index \* 2\)/.test(studio)
      && /splitter\.connect\(merger,\s*1,\s*3 \+ index \* 2\)/.test(studio),
  ],
  [
    "offline blocks extract matching sidechain channels and pass them to IPC",
    /const sidechains = auxiliaryBuses\.map/.test(studio)
      && /auxiliaryLeftChannels\[index\]\.slice/.test(studio)
      && /auxiliaryRightChannels\[index\]\.slice/.test(studio)
      && /blockEvents,\s*sidechains,\s*\)/.test(studio),
  ],
  [
    "sidechain-only stem sources retain their tap while their master and sends are muted",
    /sidechainOnlyTracks/.test(studio)
      && /node\.masterSend\.gain\.setTargetAtTime\(sidechainOnly \? 0 : 1/.test(studio)
      && /sidechainOnly \? 0 : settings\.delaySend/.test(studio)
      && /sidechainOnly \? 0 : settings\.reverbSend/.test(studio),
  ],
  [
    "audio clips are rendered and loaded when they feed an auxiliary sidechain",
    /sidechainTracks\.includes\("audioClips"\)/.test(studio)
      && /audioClipsUsedAsSidechain/.test(studio),
  ],
  [
    "offline capture channels are excluded from final stereo exports",
    /const channels = \[\s*rendered\.getChannelData\(0\),\s*rendered\.getChannelData\(1\),\s*\]/.test(studio)
      && /context\.createBuffer\(2,\s*length,\s*rendered\.sampleRate\)/.test(studio),
  ],
  [
    "offline instrument Melody sidechain limitation is reported instead of silently exporting silence",
    /The Melody sidechain source is unavailable while a VST3 instrument/.test(studio),
  ],
  [
    "offline sidechain regression test is part of the VST3 audio test command",
    packageJson.scripts["test:vst3-audio"].includes("test-vst3-offline-sidechain-render.cjs"),
  ],
];

for (const [name, passed] of checks) {
  assert.ok(passed, name);
  console.log(`✅ ${name}`);
}

console.log(`\n${checks.length} offline VST3 sidechain render checks passed.`);
