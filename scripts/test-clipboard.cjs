const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const source = fs.readFileSync(
  path.join(__dirname, "../src/shared/clipboard.ts"),
  "utf8"
);

const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;

const loaded = { exports: {} };
new Function("require", "module", "exports", compiled)(
  require, loaded, loaded.exports
);

const { cloneClipboardData } = loaded.exports;

let passed = 0;
function test(name, callback) {
  callback();
  passed += 1;
  console.log(`PASS: ${name}`);
}

test("Clones nested objects and arrays independently", () => {
  const source = {
    points: [{ x: 10, y: 20 }],
    gradient: { stops: [{ color: "#fff", position: 0 }] },
  };
  const copied = cloneClipboardData(source);

  assert.deepEqual(copied, source);
  assert.notStrictEqual(copied, source);
  assert.notStrictEqual(copied.points, source.points);
  assert.notStrictEqual(copied.points[0], source.points[0]);
  assert.notStrictEqual(copied.gradient.stops[0], source.gradient.stops[0]);
});

test("Changes to the source do not affect the clipboard snapshot", () => {
  const source = { points: [{ x: 10, y: 20 }] };
  const copied = cloneClipboardData(source);

  source.points[0].x = 99;
  source.points.push({ x: 30, y: 40 });

  assert.deepEqual(copied.points, [{ x: 10, y: 20 }]);
});

test("Changes to the snapshot do not affect the source", () => {
  const source = { keyframes: [{ id: "a", position: { x: 10, y: 20 } }] };
  const copied = cloneClipboardData(source);

  copied.keyframes[0].position.x = 500;
  copied.keyframes.push({ id: "b", position: { x: 0, y: 0 } });

  assert.equal(source.keyframes[0].position.x, 10);
  assert.equal(source.keyframes.length, 1);
});

test("Clones arrays of project objects independently", () => {
  const source = [
    { id: "one", data: { values: [1, 2, 3] } },
    { id: "two", data: { values: [4, 5, 6] } },
  ];
  const copied = cloneClipboardData(source);

  copied[0].data.values[0] = 100;
  assert.equal(source[0].data.values[0], 1);
});

test("Preserves primitive clipboard values", () => {
  assert.equal(cloneClipboardData("clip"), "clip");
  assert.equal(cloneClipboardData(42), 42);
  assert.equal(cloneClipboardData(null), null);
});

console.log(`\n${passed} clipboard tests passed.`);
