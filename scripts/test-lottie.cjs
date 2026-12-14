const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

function loadTypeScript(file, imports = {}) {
  const source = fs.readFileSync(file, "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020
    }
  }).outputText;

  const module = { exports: {} };
  const localRequire = id => imports[id] || require(id);

  new Function("require", "module", "exports", compiled)(
    localRequire,
    module,
    module.exports
  );

  return module.exports;
}

const root = path.resolve(__dirname, "..");
const cartoon = loadTypeScript(path.join(root, "src/animation/cartoon.ts"));
const model = loadTypeScript(
  path.join(root, "src/animation/model.ts"),
  { "./cartoon": cartoon }
);
const lottie = loadTypeScript(
  path.join(root, "src/animation/lottie.ts"),
  { "./model": model }
);

const rectangle = model.createAnimationObject("rect-1", "rect", 0);
const first = model.upsertAnimationKeyframe(rectangle, 0, {
  x: 100, y: 120, width: 240, height: 150, rotation: 0, opacity: 1
});
const animated = model.upsertAnimationKeyframe(first, 1, {
  x: 300, y: 220, width: 300, height: 180, rotation: 45, opacity: 0.5
});

const project = {
  width: 1200,
  height: 800,
  duration: 4,
  fps: 12,
  background: "#ffffff",
  objects: [animated]
};

const document = lottie.createLottieAnimation(project);
assert.equal(document.v, "5.12.2");
assert.equal(document.fr, 12);
assert.equal(document.op, 48);
assert.equal(document.w, 1200);
assert.equal(document.h, 800);
assert.equal(document.layers.length, 2);
assert.equal(document.layers[1].ty, 1);
assert.equal(document.layers[1].sc, "#ffffff");
assert.equal(document.layers[0].ty, 4);
assert.equal(document.layers[0].ks.p.a, 1);
assert.equal(document.layers[0].ks.r.a, 1);
assert.equal(document.layers[0].ks.s.a, 1);
assert.equal(document.layers[0].shapes[0].it[0].ty, "rc");
console.log("PASS: Lottie vector layers and transform keyframes");

const text = model.createAnimationObject("text-1", "text", 1);
text.text = "KatZ Studio";
const textDocument = lottie.createLottieAnimation({
  ...project,
  objects: [text]
});

assert.equal(textDocument.layers[0].ty, 5);
assert.equal(textDocument.layers[0].t.d.k[0].s.t, "KatZ Studio");
assert.equal(textDocument.fonts.list[0].fFamily, "Arial");
console.log("PASS: Lottie text layer and font metadata");

const hidden = { ...rectangle, visible: false };
const hiddenDocument = lottie.createLottieAnimation({
  ...project,
  objects: [hidden]
});
assert.equal(hiddenDocument.layers.length, 1);
assert.equal(hiddenDocument.layers[0].ty, 1);
console.log("PASS: Hidden objects are excluded");

console.log("3/3 Lottie export tests passed.");
