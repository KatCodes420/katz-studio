import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createMusicVault } from "../electron/music-vault.mjs";

const directory = await mkdtemp(path.join(os.tmpdir(), "katz-vault-test-"));
const vaultPath = path.join(directory, "music-vault.json");
const passphrase = "correct horse battery staple";
const plaintext = JSON.stringify({
  project: "Katz Studio",
  notes: [{ pitch: 69, start: 2, length: 4, velocity: 0.8 }],
  privatePluginState: "example-secret-state",
});

try {
  const vault = createMusicVault({ vaultFilePath: vaultPath });

  const initial = await vault.getStatus();
  assert.equal(initial.configured, false);
  assert.equal(initial.unlocked, false);

  const setup = await vault.setup(passphrase);
  assert.equal(setup.configured, true);
  assert.equal(setup.unlocked, true);
  assert.equal(setup.algorithms.kem, "ML-KEM-1024");
  assert.equal(setup.algorithms.kdf, "HKDF-SHA-512");
  assert.equal(setup.algorithms.cipher, "AES-256-GCM");
  console.log("PASS: vault setup and algorithm metadata");

  const mismatchedStore = JSON.parse(await readFile(vaultPath, "utf8"));
  const { publicKey: unrelatedPublicKey } =
    generateKeyPairSync("ml-kem-1024");
  mismatchedStore.publicKey = unrelatedPublicKey.export({ format: "jwk" });

  const mismatchedPath = path.join(directory, "mismatched-vault.json");
  await writeFile(mismatchedPath, JSON.stringify(mismatchedStore), {
    encoding: "utf8",
    mode: 0o600,
    flag: "wx",
  });

  const mismatchedVault = createMusicVault({
    vaultFilePath: mismatchedPath,
  });

  await assert.rejects(
    mismatchedVault.unlock(passphrase),
    /Incorrect passphrase or damaged vault/i,
  );
  assert.equal((await mismatchedVault.getStatus()).unlocked, false);
  console.log("PASS: mismatched ML-KEM public/private keys are rejected");

  const encrypted = await vault.encryptText(plaintext);
  assert.notEqual(encrypted, plaintext);
  assert.equal(encrypted.includes("example-secret-state"), false);
  console.log("PASS: project encryption hides plaintext");

  const envelope = JSON.parse(encrypted);
  const decrypted = await vault.decryptText(encrypted);
  assert.equal(decrypted, plaintext);
  console.log("PASS: ML-KEM-1024/HKDF-SHA-512/AES-256-GCM round trip");

  const secondEnvelope = await vault.encryptText(plaintext);
  assert.notEqual(secondEnvelope, encrypted);
  console.log("PASS: each encryption uses fresh encapsulation and nonce");

  const tampered = JSON.parse(encrypted);
  const bytes = Buffer.from(tampered.ciphertext, "base64");
  bytes[0] ^= 1;
  tampered.ciphertext = bytes.toString("base64");
  await assert.rejects(
    vault.decryptText(JSON.stringify(tampered)),
    /authentication failed/i,
  );
  console.log("PASS: modified ciphertext is rejected");

  await vault.lock();
  assert.equal((await vault.getStatus()).unlocked, false);
  await assert.rejects(vault.encryptText(plaintext), /Unlock/i);
  await assert.rejects(vault.decryptText(encrypted), /Unlock/i);
  console.log("PASS: locked vault refuses encryption and decryption");

  const restartedVault = createMusicVault({ vaultFilePath: vaultPath });
  assert.equal((await restartedVault.getStatus()).configured, true);
  assert.equal((await restartedVault.getStatus()).unlocked, false);
  await assert.rejects(
    restartedVault.unlock("incorrect passphrase"),
    /Incorrect passphrase/i,
  );
  assert.equal((await restartedVault.getStatus()).unlocked, false);
  console.log("PASS: restart locks vault and wrong passphrase is rejected");

  await restartedVault.unlock(passphrase);
  assert.equal(await restartedVault.decryptText(encrypted), plaintext);
  console.log("PASS: correct passphrase restores access after restart");

  const backupPath = path.join(directory, "music-vault.backup.json");
  await restartedVault.exportBackup(backupPath);
  const backupContents = await readFile(backupPath, "utf8");
  assert.equal(backupContents.includes(passphrase), false);
  assert.equal(backupContents.includes("example-secret-state"), false);
  console.log("PASS: portable backup contains only wrapped key material");

  const restoredPath = path.join(directory, "restored-vault.json");
  const restoredVault = createMusicVault({ vaultFilePath: restoredPath });
  const restoredStatus = await restoredVault.restoreBackup(backupPath);
  assert.equal(restoredStatus.configured, true);
  assert.equal(restoredStatus.unlocked, false);
  console.log("PASS: restoring a backup leaves the vault locked");

  await assert.rejects(
    restoredVault.unlock("incorrect passphrase"),
    /Incorrect passphrase/i,
  );
  await restoredVault.unlock(passphrase);
  assert.equal(await restoredVault.decryptText(encrypted), plaintext);
  console.log("PASS: restored backup decrypts projects with the original passphrase");

  const store = await readFile(vaultPath, "utf8");
  assert.equal(store.includes(passphrase), false);
  assert.equal(store.includes("example-secret-state"), false);
  console.log("PASS: vault file contains neither passphrase nor project plaintext");

  await assert.rejects(
    restartedVault.setup(passphrase),
    /already exists/i,
  );
  console.log("PASS: existing vault cannot be silently replaced");

  const invalidEnvelope = JSON.stringify({
    ...envelope,
    version: 999,
  });
  await assert.rejects(
    restartedVault.decryptText(invalidEnvelope),
    /Unsupported/i,
  );
  console.log("PASS: unsupported envelope versions are rejected");

  console.log("\n15 music vault checks passed; 0 failed.");
} finally {
  await rm(directory, { recursive: true, force: true });
}
