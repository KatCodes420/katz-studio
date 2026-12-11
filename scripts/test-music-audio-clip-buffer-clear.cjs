const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const filename = path.resolve("src/music/audioClipPlayback.ts");
const source = fs.readFileSync(filename, "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
  },
}).outputText;

const loaded = new Module(filename, module);
loaded.filename = filename;
loaded.paths = Module._nodeModulePaths(path.dirname(filename));
loaded._compile(compiled, filename);

const { clearMusicAudioClipBuffers } = loaded.exports;
assert.equal(typeof clearMusicAudioClipBuffers, "function");

const channels = [
  new Float32Array([0.25, -0.5, 1]),
  new Float32Array([-1, 0.75, 0.125]),
];
const mockBuffer = {
  numberOfChannels: channels.length,
  getChannelData(channel) {
    return channels[channel];
  },
};
const cache = new Map([["asset-a", mockBuffer]]);

clearMusicAudioClipBuffers(cache);

assert.equal(cache.size, 0, "the decoded buffer cache should be emptied");
for (const channel of channels) {
  assert.deepEqual([...channel], [0, 0, 0], "PCM samples should be zeroed");
}

clearMusicAudioClipBuffers(new Map());
console.log("PASS: cached decoded audio is zeroed and released");
console.log("PASS: clearing an empty cache is safe");
console.log("\n2 Music audio buffer clearing tests passed; 0 failed.");
