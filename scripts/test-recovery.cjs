const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

const source = fs.readFileSync(
  path.join(__dirname, "../src/storage/recoveryModel.ts"),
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
  createRecoverySnapshot,
  parseRecoverySnapshot,
  isRecoveryNewer,
} = loaded.exports;

let passed = 0;
function test(name, callback) {
  callback();
  passed += 1;
  console.log(`PASS: ${name}`);
}

test("Creates a versioned recovery snapshot", () => {
  assert.deepEqual(createRecoverySnapshot({ shapes: [] }, 123), {
    version: 1,
    savedAt: 123,
    data: { shapes: [] },
  });
});

test("Parses a valid recovery snapshot", () => {
  const snapshot = { version: 1, savedAt: 456, data: ["project"] };
  assert.deepEqual(parseRecoverySnapshot(snapshot), snapshot);
});

test("Rejects unsupported snapshot versions", () => {
  assert.equal(parseRecoverySnapshot({ version: 2, savedAt: 1, data: [] }), null);
});

test("Rejects invalid timestamps", () => {
  assert.equal(parseRecoverySnapshot({ version: 1, savedAt: NaN, data: [] }), null);
  assert.equal(parseRecoverySnapshot({ version: 1, savedAt: -1, data: [] }), null);
  assert.equal(parseRecoverySnapshot({ version: 1, savedAt: "now", data: [] }), null);
});

test("Rejects missing snapshot data", () => {
  assert.equal(parseRecoverySnapshot({ version: 1, savedAt: 1 }), null);
});

test("Rejects null and non-object values", () => {
  assert.equal(parseRecoverySnapshot(null), null);
  assert.equal(parseRecoverySnapshot("invalid"), null);
  assert.equal(parseRecoverySnapshot([]), null);
});

test("Detects a recovery snapshot newer than the primary save", () => {
  const snapshot = createRecoverySnapshot([], 200);
  assert.equal(isRecoveryNewer(snapshot, 100), true);
});

test("Does not offer an older or equally recent snapshot", () => {
  const snapshot = createRecoverySnapshot([], 200);
  assert.equal(isRecoveryNewer(snapshot, 200), false);
  assert.equal(isRecoveryNewer(snapshot, 300), false);
});

test("A missing recovery snapshot is not offered", () => {
  assert.equal(isRecoveryNewer(null, 0), false);
});

console.log(`\n${passed} recovery tests passed.`);
