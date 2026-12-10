const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const {
  writeJsonAtomically,
  backupValidAutosave,
  readAutosaveWithBackup,
} = require("../server/projectStorage.mjs");

const directory = fs.mkdtempSync(
  path.join(os.tmpdir(), "katz-video-recovery-")
);
const primary = path.join(directory, "autosave.json");
const backup = path.join(directory, "autosave.previous.json");

function validate(document) {
  if (
    !document ||
    document.schemaVersion !== 1 ||
    typeof document.id !== "string" ||
    !Array.isArray(document.clips) ||
    !Array.isArray(document.tracks)
  ) {
    throw new Error("Invalid test project");
  }
}

function project(id) {
  return {
    schemaVersion: 1,
    id,
    clips: [],
    tracks: [],
  };
}

let passed = 0;

function test(name, callback) {
  callback();
  passed += 1;
  console.log(`PASS: ${name}`);
}

try {
  test("First autosave does not create an unnecessary backup", () => {
    writeJsonAtomically(primary, project("first"));
    assert.equal(backupValidAutosave(primary, backup, validate), true);
    assert.deepEqual(JSON.parse(fs.readFileSync(backup, "utf8")), project("first"));
  });

  test("Valid current autosave takes precedence over backup", () => {
    writeJsonAtomically(primary, project("current"));
    const result = readAutosaveWithBackup(primary, backup, validate);
    assert.equal(result.recovered, false);
    assert.equal(result.document.id, "current");
  });

  test("Damaged autosave is restored from the previous valid copy", () => {
    fs.writeFileSync(primary, '{"damaged":');
    const result = readAutosaveWithBackup(primary, backup, validate);

    assert.equal(result.recovered, true);
    assert.equal(result.document.id, "first");
    assert.deepEqual(JSON.parse(fs.readFileSync(primary, "utf8")), project("first"));
  });

  test("Missing autosave is restored from backup", () => {
    fs.unlinkSync(primary);
    const result = readAutosaveWithBackup(primary, backup, validate);

    assert.equal(result.recovered, true);
    assert.equal(result.document.id, "first");
    assert.equal(fs.existsSync(primary), true);
  });

  test("A damaged primary never replaces a valid backup", () => {
    fs.writeFileSync(primary, "not valid JSON");
    assert.equal(backupValidAutosave(primary, backup, validate), false);
    assert.equal(
      JSON.parse(fs.readFileSync(backup, "utf8")).id,
      "first"
    );
  });

  test("Invalid backup is not restored", () => {
    fs.writeFileSync(primary, "broken");
    fs.writeFileSync(backup, '{"schemaVersion":2}');
    assert.equal(readAutosaveWithBackup(primary, backup, validate), null);
  });

  test("No recovery is reported when both files are missing", () => {
    fs.rmSync(primary, { force: true });
    fs.rmSync(backup, { force: true });
    assert.equal(readAutosaveWithBackup(primary, backup, validate), null);
  });

  test("Atomic writes leave no temporary files behind", () => {
    writeJsonAtomically(primary, project("atomic"));
    const temporaryFiles = fs.readdirSync(directory)
      .filter(name => name.endsWith(".tmp"));
    assert.deepEqual(temporaryFiles, []);
    assert.equal(JSON.parse(fs.readFileSync(primary, "utf8")).id, "atomic");
  });

  console.log(`\n${passed} Video recovery tests passed.`);
} finally {
  fs.rmSync(directory, { recursive: true, force: true });
}
