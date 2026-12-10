import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

function readValidatedJson(file, validate) {
  if (!fs.existsSync(file)) return null;

  try {
    const value = JSON.parse(fs.readFileSync(file, "utf8"));
    validate(value);
    return value;
  } catch {
    return null;
  }
}

export function writeJsonAtomically(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });

  const temporary = `${file}.${crypto.randomUUID()}.tmp`;

  try {
    fs.writeFileSync(temporary, JSON.stringify(value, null, 2), {
      flag: "wx",
    });
    fs.renameSync(temporary, file);
  } catch (error) {
    try {
      fs.unlinkSync(temporary);
    } catch {
      // Ignore cleanup errors; preserve the original write error.
    }
    throw error;
  }
}

export function backupValidAutosave(primary, backup, validate) {
  const previous = readValidatedJson(primary, validate);
  if (previous === null) return false;

  writeJsonAtomically(backup, previous);
  return true;
}

export function readAutosaveWithBackup(primary, backup, validate) {
  const current = readValidatedJson(primary, validate);

  if (current !== null) {
    return { document: current, recovered: false };
  }

  const previous = readValidatedJson(backup, validate);
  if (previous === null) return null;

  writeJsonAtomically(primary, previous);
  return { document: previous, recovered: true };
}
