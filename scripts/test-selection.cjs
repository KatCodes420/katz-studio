const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const source = fs.readFileSync(
  path.join(__dirname, "../src/shared/selection.ts"),
  "utf8"
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
  },
}).outputText;

const loaded = { exports: {} };
new Function("require", "module", "exports", compiled)(
  require, loaded, loaded.exports
);

const {
  normalizeSelection,
  toggleSelection,
  toggleSelectionGroup,
  selectRange,
} = loaded.exports;

let passed = 0;
function test(name, callback) {
  callback();
  passed += 1;
  console.log(`PASS: ${name}`);
}

test("Selection removes duplicates and preserves order", () => {
  assert.deepEqual(normalizeSelection(["b", "a", "b", "c"]), ["b", "a", "c"]);
});

test("Selection filters invalid values", () => {
  assert.deepEqual(
    normalizeSelection([1, 4, 2, 4], [1, 2, 3]),
    [1, 2]
  );
});

test("Selection does not mutate its input", () => {
  const original = ["a", "b", "a"];
  normalizeSelection(original);
  assert.deepEqual(original, ["a", "b", "a"]);
});

test("Toggle adds an unselected item", () => {
  assert.deepEqual(toggleSelection(["a"], "b"), ["a", "b"]);
});

test("Toggle removes a selected item", () => {
  assert.deepEqual(toggleSelection(["a", "b", "c"], "b"), ["a", "c"]);
});

test("Toggle rejects an invalid item", () => {
  assert.deepEqual(toggleSelection(["a"], "x", ["a", "b"]), ["a"]);
});

test("Toggle normalizes existing duplicates", () => {
  assert.deepEqual(toggleSelection(["a", "a"], "b"), ["a", "b"]);
});

test("Group toggle selects all missing items", () => {
  assert.deepEqual(
    toggleSelectionGroup(["a"], ["a", "b", "c"]),
    ["a", "b", "c"]
  );
});

test("Group toggle deselects a fully selected group", () => {
  assert.deepEqual(
    toggleSelectionGroup(["x", "a", "b"], ["a", "b"]),
    ["x"]
  );
});

test("Group toggle preserves unrelated selections", () => {
  assert.deepEqual(
    toggleSelectionGroup(["x", "a"], ["a", "b"]),
    ["x", "a", "b"]
  );
});

test("Group toggle ignores invalid group members", () => {
  assert.deepEqual(
    toggleSelectionGroup([1], [1, 2, 9], [1, 2, 3]),
    [1, 2]
  );
});

test("Toggle supports one-shot valid iterables", () => {
  const valid = (function* () { yield "a"; yield "b"; })();
  assert.deepEqual(toggleSelection(["a"], "b", valid), ["a", "b"]);
});

test("Group toggle supports one-shot valid iterables", () => {
  const valid = (function* () { yield 1; yield 2; yield 3; })();
  assert.deepEqual(toggleSelectionGroup([1], [1, 2, 9], valid), [1, 2]);
});

test("Range selection includes both endpoints", () => {
  assert.deepEqual(selectRange([0, 1, 2, 3, 4], 1, 3), [1, 2, 3]);
});

test("Range selection works in reverse order", () => {
  assert.deepEqual(selectRange([0, 1, 2, 3, 4], 3, 1), [1, 2, 3]);
});

test("Range selection supports additive selection", () => {
  assert.deepEqual(
    selectRange([0, 1, 2, 3, 4], 1, 3, [4], true),
    [4, 1, 2, 3]
  );
});

test("Range selection replaces selection when not additive", () => {
  assert.deepEqual(
    selectRange([0, 1, 2, 3], 1, 2, [0, 3]),
    [1, 2]
  );
});

test("Range selection safely handles missing anchors", () => {
  assert.deepEqual(selectRange([0, 1, 2], 8, 2, [1]), [1]);
});

test("Range selection filters invalid existing selections", () => {
  assert.deepEqual(selectRange([0, 1, 2], 0, 1, [9], true), [0, 1]);
});

console.log(`\n${passed} selection tests passed.`);
