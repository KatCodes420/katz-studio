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


const preload = readFileSync("electron/preload.cjs", "utf8");
const declarations = readFileSync("src/electron.d.ts", "utf8");

function assertTrustedAudioHandler(channel, method) {
  const marker = `ipcMain.handle(\n  "${channel}"`;
  const start = main.indexOf(marker);
  const next = main.indexOf("\nipcMain.handle(", start + 1);
  const handler = start < 0
    ? ""
    : main.slice(start, next < 0 ? undefined : next);

  assert.ok(
    handler.includes("assertTrustedMusicVaultSender(event);") &&
    handler.includes(`getMusicVault().${method}(`),
    `${channel} must authenticate its sender and call ${method}`,
  );
}

assertTrustedAudioHandler(
  "katz:music-vault:encrypt-audio-chunk",
  "encryptAudioChunk",
);
assertTrustedAudioHandler(
  "katz:music-vault:decrypt-audio-chunk",
  "decryptAudioChunk",
);
console.log("PASS: binary audio IPC handlers require a trusted renderer");

assert.ok(
  preload.includes('"katz:music-vault:encrypt-audio-chunk"') &&
  preload.includes('"katz:music-vault:decrypt-audio-chunk"'),
  "Preload must expose both binary audio operations",
);
console.log("PASS: preload exposes the authenticated binary audio methods");

assert.ok(
  declarations.includes("encryptAudioChunk:") &&
  declarations.includes("decryptAudioChunk:") &&
  declarations.includes("bytes: Uint8Array") &&
  declarations.includes("envelope: string") &&
  declarations.includes("Promise<Uint8Array>"),
  "Renderer declarations must describe binary audio encryption and decryption",
);
console.log("PASS: binary audio bridge types are declared");

console.log("Music vault UI security checks passed (11 checks).");
