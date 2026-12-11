import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import {
  createMusicAudioAssetStore,
  MUSIC_AUDIO_ASSET_STORAGE_PREFIX,
  MUSIC_AUDIO_CHUNK_BYTES,
} from "../src/music/audioAssets.ts";

function createMemoryStorage(failOnWrite = 0) {
  const values = new Map();
  let writes = 0;

  return {
    values,
    async get(key) {
      return values.has(key) ? structuredClone(values.get(key)) : undefined;
    },
    async set(key, value) {
      writes++;
      if (failOnWrite && writes === failOnWrite) {
        throw new Error("Simulated IndexedDB write failure.");
      }
      values.set(key, structuredClone(value));
    },
    async del(key) {
      values.delete(key);
    },
    async keys() {
      return [...values.keys()];
    },
  };
}

function createFakeVault() {
  return {
    async encryptAudioChunk(assetId, chunkIndex, chunkCount, bytes) {
      return JSON.stringify({
        assetId,
        chunkIndex,
        chunkCount,
        payload: Buffer.from(bytes).toString("base64"),
      });
    },
    async decryptAudioChunk(assetId, chunkIndex, chunkCount, envelope) {
      const record = JSON.parse(envelope);
      if (
        record.assetId !== assetId ||
        record.chunkIndex !== chunkIndex ||
        record.chunkCount !== chunkCount
      ) {
        throw new Error("Chunk metadata mismatch.");
      }
      return new Uint8Array(Buffer.from(record.payload, "base64"));
    },
  };
}

let generation = 0;
function createStore(storage, storeOptions = {}) {
  return createMusicAudioAssetStore({
    ...storeOptions,
    storage,
    crypto: webcrypto,
    createId: () => `generation-${++generation}`,
    now: () => 123456789,
  });
}

function makeAudio(length) {
  const bytes = new Uint8Array(length);
  for (let index = 0; index < length; index++) {
    bytes[index] = (index * 29 + 17) & 0xff;
  }
  return bytes;
}

const storage = createMemoryStorage();
const store = createStore(storage);
const audio = makeAudio(MUSIC_AUDIO_CHUNK_BYTES + 137);

const metadata = await store.putAsset({
  assetId: "drums_test_01",
  name: "Drums loop.wav",
  mimeType: "audio/wav",
  durationSeconds: 2,
  bytes: audio,
});

assert.equal(metadata.chunkCount, 2);
assert.equal(metadata.byteLength, audio.length);
assert.equal(metadata.durationSeconds, 2);
assert.equal(metadata.encrypted, false);
assert.equal((await store.listAssets())[0].durationSeconds, 2);
assert.deepEqual(
  await store.getAssetBytes("drums_test_01"),
  audio,
);
console.log("PASS: multi-chunk plaintext asset round-trip and SHA-256 verification");

await assert.rejects(
  store.putAsset({
    assetId: "drums_test_01",
    name: "Duplicate.wav",
    mimeType: "audio/wav",
    durationSeconds: 2,
    bytes: audio,
  }),
  /already exists/i,
);
console.log("PASS: duplicate asset IDs are rejected");

const vault = createFakeVault();
const encryptedStorage = createMemoryStorage();
const encryptedStore = createStore(encryptedStorage);
const encryptedAudio = makeAudio(1024 * 128);

const encryptedMetadata = await encryptedStore.putAsset(
  {
    assetId: "encrypted_loop",
    name: "Encrypted loop.wav",
    mimeType: "audio/wav",
    durationSeconds: 2,
    bytes: encryptedAudio,
  },
  { vault, requireEncryption: true },
);

assert.equal(encryptedMetadata.encrypted, true);
assert.equal(encryptedMetadata.durationSeconds, 2);
const encryptedChunk = [...encryptedStorage.values.entries()].find(
  ([key]) => key.includes(":generation:") && key.endsWith(":chunk:0"),
)?.[1];

assert.equal(typeof encryptedChunk, "string");
assert.equal(encryptedChunk.includes("17,46,75"), false);
await assert.rejects(
  encryptedStore.getAssetBytes("encrypted_loop"),
  /Unlock/i,
);
assert.deepEqual(
  await encryptedStore.getAssetBytes("encrypted_loop", { vault }),
  encryptedAudio,
);
console.log("PASS: encrypted chunks require the vault and decrypt correctly");

const migrationStorage = createMemoryStorage();
const migrationSeedStore = createStore(migrationStorage);
const migrationAudio = makeAudio(70000);

await migrationSeedStore.putAsset({
  assetId: "migration_loop",
  name: "Migration.wav",
  mimeType: "audio/wav",
  durationSeconds: 2,
  bytes: migrationAudio,
});

const migrationStore = createStore(migrationStorage, {
  requireEncryption: true,
});

await assert.rejects(
  migrationStore.getAssetBytes("migration_loop"),
  /must be encrypted/i,
);
await assert.rejects(
  migrationStore.putAsset({
    assetId: "plaintext_blocked",
    name: "Blocked.wav",
    mimeType: "audio/wav",
    durationSeconds: 2,
    bytes: new Uint8Array([1, 2, 3]),
  }),
  /Unlock/i,
);
console.log("PASS: strict vault storage refuses plaintext reads and writes");

assert.equal(await migrationStore.migrateToEncrypted(vault), 1);
assert.equal(
  (await migrationStore.listAssets())[0].encrypted,
  true,
);
await assert.rejects(
  migrationStore.getAssetBytes("migration_loop"),
  /Unlock/i,
);
assert.deepEqual(
  await migrationStore.getAssetBytes("migration_loop", { vault }),
  migrationAudio,
);
console.log("PASS: plaintext assets migrate safely to encrypted generations");

const integrityStorage = createMemoryStorage();
const integrityStore = createStore(integrityStorage);
await integrityStore.putAsset({
  assetId: "integrity_loop",
  name: "Integrity.wav",
  mimeType: "audio/wav",
  durationSeconds: 2,
  bytes: makeAudio(2048),
});

const integrityKey = [...integrityStorage.values.keys()].find(
  (key) => key.includes("integrity_loop") && key.endsWith(":chunk:0"),
);
const damaged = integrityStorage.values.get(integrityKey);
damaged[0] ^= 0xff;
integrityStorage.values.set(integrityKey, damaged);

await assert.rejects(
  integrityStore.getAssetBytes("integrity_loop"),
  /integrity check failed/i,
);
console.log("PASS: modified plaintext chunks fail the asset integrity check");

const failingStorage = createMemoryStorage(2);
const failingStore = createStore(failingStorage);
await assert.rejects(
  failingStore.putAsset({
    assetId: "interrupted_asset",
    name: "Interrupted.wav",
    mimeType: "audio/wav",
    durationSeconds: 2,
    bytes: audio,
  }),
  /Simulated IndexedDB write failure/i,
);
assert.equal(
  [...failingStorage.values.keys()].some((key) =>
    key.startsWith(`${MUSIC_AUDIO_ASSET_STORAGE_PREFIX}interrupted_asset:`),
  ),
  false,
);
console.log("PASS: interrupted writes do not leave committed assets or chunks");

const orphanStorage = createMemoryStorage();
const orphanStore = createStore(orphanStorage);
await orphanStorage.set(
  `${MUSIC_AUDIO_ASSET_STORAGE_PREFIX}orphan:generation:old-generation:chunk:0`,
  new Uint8Array([1, 2, 3]),
);
assert.equal(await orphanStore.cleanupOrphanedChunks(), 1);
console.log("PASS: orphaned chunks are removed without a manifest");

assert.equal(await migrationStore.deleteAsset("migration_loop"), true);
assert.equal(await migrationStore.deleteAsset("migration_loop"), false);
assert.deepEqual(await migrationStore.listAssets(), []);
console.log("PASS: deleting an asset removes its manifest and stored generations");

await assert.rejects(
  store.putAsset({
    assetId: "invalid_mime",
    name: "Not audio.bin",
    mimeType: "application/octet-stream",
    bytes: new Uint8Array([1]),
  }),
  /Invalid audio asset name or MIME type/i,
);
console.log("PASS: unsupported media types are rejected");

await assert.rejects(
  store.putAsset({
    assetId: "missing_duration",
    name: "Missing duration.wav",
    mimeType: "audio/wav",
    bytes: new Uint8Array([1]),
  }),
  /duration must be greater than 0/i,
);
await assert.rejects(
  store.putAsset({
    assetId: "invalid_duration",
    name: "Invalid duration.wav",
    mimeType: "audio/wav",
    durationSeconds: Number.NaN,
    bytes: new Uint8Array([1]),
  }),
  /duration must be greater than 0/i,
);
await assert.rejects(
  store.putAsset({
    assetId: "excessive_duration",
    name: "Long duration.wav",
    mimeType: "audio/wav",
    durationSeconds: 24 * 60 * 60 + 1,
    bytes: new Uint8Array([1]),
  }),
  /duration must be greater than 0/i,
);
console.log("PASS: missing, invalid and excessive audio durations are rejected");

console.log("\n11 Music audio asset storage tests passed; 0 failed.");
