const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const cartoonSource = fs.readFileSync(
  path.join(__dirname, "../src/animation/cartoon.ts"),
  "utf8"
);
const cartoonCode = ts.transpileModule(cartoonSource, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020
  }
}).outputText;

const cartoonLoaded = { exports: {} };
new Function("module", "exports", cartoonCode)(
  cartoonLoaded,
  cartoonLoaded.exports
);

const source = fs.readFileSync(
  path.join(__dirname, "../src/animation/model.ts"),
  "utf8"
);
const code = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020
  }
}).outputText;

const loaded = { exports: {} };
const localRequire = id => {
  if (id === "./cartoon") return cartoonLoaded.exports;
  return require(id);
};

new Function("require", "module", "exports", code)(
  localRequire, loaded, loaded.exports
);

const { isValidAnimationCanvasSize } = loaded.exports;

for (const [width, height] of [
  [1200, 800],
  [1920, 1080],
  [3840, 2160],
  [1080, 1080],
  [1080, 1350],
  [1080, 1920],
  [2160, 3840],
  [4096, 4096],
  [16, 16]
]) {
  assert.equal(isValidAnimationCanvasSize(width, height), true);
}
console.log("PASS: Standard canvas presets and maximum dimensions");

for (const [width, height] of [
  [15, 800],
  [1200, 15],
  [4097, 1080],
  [1080, 4097],
  [5000, 5000],
  [4096, 4096.5],
  [NaN, 800],
  [1200, Infinity]
]) {
  assert.equal(isValidAnimationCanvasSize(width, height), false);
}
console.log("PASS: Invalid canvas dimensions are rejected");
console.log("2/2 canvas size tests passed.");
