import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const music = readFileSync("src/components/MusicStudio.tsx", "utf8");
const main = readFileSync("electron/main.mjs", "utf8");

assert.ok(
  music.includes(String.raw`typeof navigator !== "undefined" && /\bElectron\//.test(navigator.userAgent);`),
  "Electron runtime detection must be present",
);

assert.ok(
  music.includes('IS_ELECTRON_RUNTIME ? "error" : "unavailable"'),
  "Missing native bridge must fail closed in Electron",
);

assert.ok(
  music.includes('if ((IS_ELECTRON_RUNTIME || window.katzMusicVault) && vaultGate !== "unlocked") return;'),
  "Recovery must wait for an unlocked Electron vault",
);

assert.ok(
  music.includes('if (!recoveryReady || ((IS_ELECTRON_RUNTIME || bridge) && vaultGate !== "unlocked")) return;'),
  "Autosave must wait for an unlocked Electron vault",
);

assert.ok(
  music.includes('{vaultGate === "error" && window.katzMusicVault && ('),
  "Retry button must only appear when a bridge exists",
);

assert.ok(
  music.includes("await saveRecoverySnapshot(RECOVERY_KEY, recoveryPayload, savedAt);"),
  "Browser recovery fallback must remain available",
);

assert.ok(
  !music.includes('console.warn("Music recovery check failed:", error)') &&
  !music.includes('console.warn("Music project autosave failed:", error)'),
  "Raw recovery/autosave exception objects must not be logged",
);

assert.ok(
  (main.match(/KATZ_STUDIO_INPUT_DIAGNOSTICS !== "1"/g) || []).length >= 3,
  "Input diagnostics must be opt-in",
);

console.log("Music vault UI security checks passed (8 checks).");
