const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const source = fs.readFileSync(
  path.join(__dirname, "../src/shared/history.ts"),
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
  MAX_UNDO_STEPS,
  MAX_HISTORY_STATES,
  recordHistorySnapshot,
  undoHistorySnapshot,
  redoHistorySnapshot,
  appendIndexedHistory,
  stepIndexedHistory,
} = loaded.exports;

let passed = 0;
function test(name, callback) {
  callback();
  passed += 1;
  console.log(`PASS: ${name}`);
}

test("History record adds a past snapshot and clears redo", () => {
  const history = { past: [1, 2], future: [4, 5] };
  assert.deepEqual(recordHistorySnapshot(history, 3), {
    past: [1, 2, 3],
    future: [],
  });
});

test("History record respects the undo limit", () => {
  const past = Array.from({ length: 105 }, (_, index) => index);
  const next = recordHistorySnapshot(
    { past, future: [] },
    105
  );
  assert.equal(next.past.length, MAX_UNDO_STEPS);
  assert.equal(next.past[0], 6);
  assert.equal(next.past.at(-1), 105);
});

test("Undo restores the latest past snapshot", () => {
  const result = undoHistorySnapshot(
    { past: ["a", "b"], future: [] },
    "current"
  );
  assert.equal(result.snapshot, "b");
  assert.deepEqual(result.history, {
    past: ["a"],
    future: ["current"],
  });
});

test("Undo with empty history makes no change", () => {
  const history = { past: [], future: [] };
  const result = undoHistorySnapshot(history, "current");
  assert.equal(result.snapshot, null);
  assert.strictEqual(result.history, history);
});

test("Redo restores the latest future snapshot", () => {
  const result = redoHistorySnapshot(
    { past: ["a"], future: ["b", "c"] },
    "current"
  );
  assert.equal(result.snapshot, "c");
  assert.deepEqual(result.history, {
    past: ["a", "current"],
    future: ["b"],
  });
});

test("Redo with empty history makes no change", () => {
  const history = { past: ["a"], future: [] };
  const result = redoHistorySnapshot(history, "current");
  assert.equal(result.snapshot, null);
  assert.strictEqual(result.history, history);
});

test("Undo and redo preserve the configured stack limit", () => {
  const past = Array.from({ length: 100 }, (_, index) => index);
  const undone = undoHistorySnapshot(
    { past, future: [] },
    100
  );
  assert.equal(undone.snapshot, 99);
  const redone = redoHistorySnapshot(undone.history, 99);
  assert.equal(redone.snapshot, 100);
  assert.equal(redone.history.past.length, 100);
});

test("Indexed history appends a new state", () => {
  assert.deepEqual(
    appendIndexedHistory({ entries: ["a", "b"], index: 1 }, "c"),
    { entries: ["a", "b", "c"], index: 2 }
  );
});

test("Indexed history discards redo states after a new edit", () => {
  assert.deepEqual(
    appendIndexedHistory({ entries: ["a", "b", "c"], index: 1 }, "new"),
    { entries: ["a", "b", "new"], index: 2 }
  );
});

test("Indexed history is capped at 101 states", () => {
  const entries = Array.from({ length: 101 }, (_, index) => index);
  const next = appendIndexedHistory(
    { entries, index: 100 },
    101
  );
  assert.equal(next.entries.length, MAX_HISTORY_STATES);
  assert.equal(next.entries[0], 1);
  assert.equal(next.entries.at(-1), 101);
});

test("Indexed undo and redo move one state", () => {
  const history = { entries: ["a", "b", "c"], index: 2 };
  const undo = stepIndexedHistory(history, -1);
  assert.equal(undo.snapshot, "b");
  assert.equal(undo.history.index, 1);

  const redo = stepIndexedHistory(undo.history, 1);
  assert.equal(redo.snapshot, "c");
  assert.equal(redo.history.index, 2);
});

test("Indexed history does not move beyond its boundaries", () => {
  const history = { entries: ["a"], index: 0 };
  assert.equal(stepIndexedHistory(history, -1).snapshot, null);
  assert.equal(stepIndexedHistory(history, 1).snapshot, null);
});

test("History helpers do not mutate stack inputs", () => {
  const history = { past: ["a"], future: ["b"] };
  recordHistorySnapshot(history, "c");
  undoHistorySnapshot(history, "current");
  redoHistorySnapshot(history, "current");
  assert.deepEqual(history, { past: ["a"], future: ["b"] });
});

console.log(`\n${passed} history tests passed.`);
