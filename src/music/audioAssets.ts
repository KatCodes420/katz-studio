import { del, get, keys, set } from "idb-keyval";

export const MUSIC_AUDIO_ASSET_STORAGE_PREFIX =
  "katz-studio:music-audio:v1:";

export const MUSIC_AUDIO_CHUNK_BYTES = 4 * 1024 * 1024;
export const MUSIC_AUDIO_ASSET_MAX_BYTES = 512 * 1024 * 1024;
export const MUSIC_AUDIO_ASSET_MAX_DURATION_SECONDS = 24 * 60 * 60;
export const MUSIC_AUDIO_ASSET_MAX_CHUNKS =
  MUSIC_AUDIO_ASSET_MAX_BYTES / MUSIC_AUDIO_CHUNK_BYTES;

const MANIFEST_FORMAT = "katz-studio-music-audio-asset";
const MANIFEST_VERSION = 1;

export type MusicAudioAssetVault = {
  encryptAudioChunk: (
    assetId: string,
    chunkIndex: number,
    chunkCount: number,
    bytes: Uint8Array,
  ) => Promise<string>;
  decryptAudioChunk: (
    assetId: string,
    chunkIndex: number,
    chunkCount: number,
    envelope: string,
  ) => Promise<Uint8Array>;
};

export type MusicAudioAssetMetadata = {
  id: string;
  name: string;
  mimeType: string;
  byteLength: number;
  durationSeconds: number;
  chunkCount: number;
  sha256: string;
  encrypted: boolean;
  createdAt: number;
};

export type PutMusicAudioAssetInput = {
  assetId: string;
  name: string;
  mimeType: string;
  durationSeconds: number;
  bytes: Uint8Array;
};

type StoredManifest = {
  format: typeof MANIFEST_FORMAT;
  version: typeof MANIFEST_VERSION;
  assetId: string;
  generation: string;
  name: string;
  mimeType: string;
  byteLength: number;
  durationSeconds: number;
  chunkCount: number;
  chunkByteLengths: number[];
  sha256: string;
  encrypted: boolean;
  createdAt: number;
};

type StorageAdapter = {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
  del(key: string): Promise<void>;
  keys(): Promise<string[]>;
};

type StoreOptions = {
  storage?: StorageAdapter;
  crypto?: Pick<Crypto, "subtle">;
  createId?: () => string;
  now?: () => number;
  requireEncryption?: boolean;
};

export type MusicAudioAssetStoreOptions = {
  vault?: MusicAudioAssetVault;
  requireEncryption?: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertAssetId(value: string): void {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(value)) {
    throw new Error("Invalid audio asset ID.");
  }
}

function assertGeneration(value: string): void {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(value)) {
    throw new Error("Invalid audio asset generation ID.");
  }
}

function manifestKey(assetId: string): string {
  return `${MUSIC_AUDIO_ASSET_STORAGE_PREFIX}${assetId}:manifest`;
}

function generationPrefix(assetId: string, generation: string): string {
  return `${MUSIC_AUDIO_ASSET_STORAGE_PREFIX}${assetId}:generation:${generation}:chunk:`;
}

function chunkKey(
  assetId: string,
  generation: string,
  chunkIndex: number,
): string {
  return `${generationPrefix(assetId, generation)}${chunkIndex}`;
}

function parseManifest(value: unknown, assetId: string): StoredManifest {
  if (!isRecord(value)) {
    throw new Error(`Audio asset ${assetId} has invalid metadata.`);
  }

  const lengths = value.chunkByteLengths;

  if (
    value.format !== MANIFEST_FORMAT ||
    value.version !== MANIFEST_VERSION ||
    value.assetId !== assetId ||
    typeof value.generation !== "string" ||
    typeof value.name !== "string" ||
    !value.name.trim() ||
    value.name.length > 255 ||
    typeof value.mimeType !== "string" ||
    !value.mimeType.startsWith("audio/") ||
    value.mimeType.length > 100 ||
    !Number.isSafeInteger(value.byteLength) ||
    (value.byteLength as number) < 1 ||
    (value.byteLength as number) > MUSIC_AUDIO_ASSET_MAX_BYTES ||
    typeof value.durationSeconds !== "number" ||
    !Number.isFinite(value.durationSeconds) ||
    value.durationSeconds <= 0 ||
    value.durationSeconds > MUSIC_AUDIO_ASSET_MAX_DURATION_SECONDS ||
    !Number.isSafeInteger(value.chunkCount) ||
    (value.chunkCount as number) < 1 ||
    (value.chunkCount as number) > MUSIC_AUDIO_ASSET_MAX_CHUNKS ||
    !Array.isArray(lengths) ||
    lengths.length !== value.chunkCount ||
    !lengths.every(
      (length) =>
        Number.isSafeInteger(length) &&
        length > 0 &&
        length <= MUSIC_AUDIO_CHUNK_BYTES,
    ) ||
    lengths.reduce((sum, length) => sum + length, 0) !== value.byteLength ||
    typeof value.sha256 !== "string" ||
    !/^[0-9a-f]{64}$/.test(value.sha256) ||
    typeof value.encrypted !== "boolean" ||
    typeof value.createdAt !== "number" ||
    !Number.isFinite(value.createdAt) ||
    value.createdAt < 0
  ) {
    throw new Error(`Audio asset ${assetId} has invalid metadata.`);
  }

  assertGeneration(value.generation);

  return value as unknown as StoredManifest;
}

function toMetadata(manifest: StoredManifest): MusicAudioAssetMetadata {
  return {
    id: manifest.assetId,
    name: manifest.name,
    mimeType: manifest.mimeType,
    byteLength: manifest.byteLength,
    durationSeconds: manifest.durationSeconds,
    chunkCount: manifest.chunkCount,
    sha256: manifest.sha256,
    encrypted: manifest.encrypted,
    createdAt: manifest.createdAt,
  };
}

export function createMusicAudioAssetStore(options: StoreOptions = {}) {
  const storage: StorageAdapter = options.storage ?? {
    get: (key) => get<unknown>(key),
    set: async (key, value) => {
      await set(key, value);
    },
    del: async (key) => {
      await del(key);
    },
    keys: async () => {
      const allKeys = await keys();
      return allKeys.filter((key): key is string => typeof key === "string");
    },
  };

  const cryptoProvider = options.crypto ?? globalThis.crypto;
  const createId = options.createId ?? (() => globalThis.crypto.randomUUID());
  const now = options.now ?? Date.now;
  const requireEncryption = options.requireEncryption === true;

  const inFlightAssets = new Set<string>();
  const inFlightGenerations = new Set<string>();

  async function digest(bytes: Uint8Array): Promise<string> {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);

    try {
      const result = await cryptoProvider.subtle.digest("SHA-256", copy.buffer);

      return Array.from(new Uint8Array(result))
        .map((byte) => byte.toString(16).padStart(2, "0"))
        .join("");
    } finally {
      copy.fill(0);
    }
  }

  async function readManifest(assetId: string): Promise<StoredManifest | null> {
    const value = await storage.get(manifestKey(assetId));
    if (value === undefined) return null;
    return parseManifest(value, assetId);
  }

  async function deleteGeneration(
    assetId: string,
    generation: string,
    chunkCount: number,
  ): Promise<void> {
    for (let index = 0; index < chunkCount; index++) {
      await storage.del(chunkKey(assetId, generation, index));
    }
  }

  async function writeGeneration(
    assetId: string,
    generation: string,
    bytes: Uint8Array,
    chunkCount: number,
    vault?: MusicAudioAssetVault,
  ): Promise<number[]> {
    const lengths: number[] = [];

    for (let index = 0; index < chunkCount; index++) {
      const start = index * MUSIC_AUDIO_CHUNK_BYTES;
      const end = Math.min(start + MUSIC_AUDIO_CHUNK_BYTES, bytes.byteLength);
      const chunk = bytes.subarray(start, end);

      const storedValue = vault
        ? await vault.encryptAudioChunk(assetId, index, chunkCount, chunk)
        : new Uint8Array(chunk);

      await storage.set(chunkKey(assetId, generation, index), storedValue);
      lengths.push(chunk.byteLength);
    }

    return lengths;
  }

  async function readAssetBytes(
    assetId: string,
    readOptions: MusicAudioAssetStoreOptions = {},
    allowPlaintextDuringMigration = false,
  ): Promise<Uint8Array> {
    assertAssetId(assetId);

    const manifest = await readManifest(assetId);
    if (!manifest) throw new Error(`Audio asset ${assetId} was not found.`);

    const vault = readOptions.vault;

    if (
      requireEncryption &&
      !manifest.encrypted &&
      !allowPlaintextDuringMigration
    ) {
      throw new Error("Audio asset must be encrypted before use in this vault.");
    }

    if (manifest.encrypted && !vault) {
      throw new Error("Unlock the Music Studio vault to read this audio asset.");
    }

    const result = new Uint8Array(manifest.byteLength);
    let offset = 0;

    try {
      for (let index = 0; index < manifest.chunkCount; index++) {
        const stored = await storage.get(
          chunkKey(assetId, manifest.generation, index),
        );

        let chunk: Uint8Array;

        if (manifest.encrypted) {
          if (typeof stored !== "string" || !vault) {
            throw new Error("Encrypted audio chunk is missing or invalid.");
          }

          chunk = await vault.decryptAudioChunk(
            assetId,
            index,
            manifest.chunkCount,
            stored,
          );
        } else {
          if (!(stored instanceof Uint8Array)) {
            throw new Error("Audio chunk is missing or invalid.");
          }
          chunk = new Uint8Array(stored);
        }

        try {
          if (chunk.byteLength !== manifest.chunkByteLengths[index]) {
            throw new Error("Audio chunk length does not match its manifest.");
          }

          result.set(chunk, offset);
          offset += chunk.byteLength;
        } finally {
          chunk.fill(0);
        }
      }

      if (offset !== manifest.byteLength) {
        throw new Error("Audio asset length does not match its manifest.");
      }

      if ((await digest(result)) !== manifest.sha256) {
        throw new Error("Audio asset integrity check failed.");
      }

      return result;
    } catch (error) {
      result.fill(0);
      throw error;
    }
  }

  async function getAssetBytes(
    assetId: string,
    readOptions: MusicAudioAssetStoreOptions = {},
  ): Promise<Uint8Array> {
    return readAssetBytes(assetId, readOptions, false);
  }

  async function putAsset(
    input: PutMusicAudioAssetInput,
    writeOptions: MusicAudioAssetStoreOptions = {},
  ): Promise<MusicAudioAssetMetadata> {
    const { assetId, name, mimeType, durationSeconds, bytes } = input;

    assertAssetId(assetId);

    if (inFlightAssets.has(assetId)) {
      throw new Error("This audio asset is already being written.");
    }

    if (
      typeof name !== "string" ||
      !name.trim() ||
      name.length > 255 ||
      typeof mimeType !== "string" ||
      !mimeType.startsWith("audio/") ||
      mimeType.length > 100
    ) {
      throw new Error("Invalid audio asset name or MIME type.");
    }

    if (
      !(bytes instanceof Uint8Array) ||
      bytes.byteLength < 1 ||
      bytes.byteLength > MUSIC_AUDIO_ASSET_MAX_BYTES
    ) {
      throw new Error("Audio asset must be between 1 byte and 512 MiB.");
    }

    if (
      typeof durationSeconds !== "number" ||
      !Number.isFinite(durationSeconds) ||
      durationSeconds <= 0 ||
      durationSeconds > MUSIC_AUDIO_ASSET_MAX_DURATION_SECONDS
    ) {
      throw new Error(
        "Audio asset duration must be greater than 0 and no more than 24 hours.",
      );
    }

    const vault = writeOptions.vault;
    const encrypted =
      Boolean(vault) ||
      requireEncryption ||
      writeOptions.requireEncryption === true;

    if (encrypted && !vault) {
      throw new Error("Unlock the Music Studio vault before storing audio assets.");
    }

    inFlightAssets.add(assetId);

    const source = new Uint8Array(bytes);
    let generation = "";
    let chunkCount = 0;

    try {
      if (await readManifest(assetId)) {
        throw new Error(`Audio asset ${assetId} already exists.`);
      }

      generation = createId();
      assertGeneration(generation);

      chunkCount = Math.ceil(source.byteLength / MUSIC_AUDIO_CHUNK_BYTES);

      const manifest: StoredManifest = {
        format: MANIFEST_FORMAT,
        version: MANIFEST_VERSION,
        assetId,
        generation,
        name: name.trim(),
        mimeType: mimeType.toLowerCase(),
        byteLength: source.byteLength,
        durationSeconds,
        chunkCount,
        chunkByteLengths: [],
        sha256: await digest(source),
        encrypted,
        createdAt: Math.max(0, now()),
      };

      inFlightGenerations.add(`${assetId}:${generation}`);

      manifest.chunkByteLengths = await writeGeneration(
        assetId,
        generation,
        source,
        chunkCount,
        vault,
      );

      // The manifest is the commit marker. Readers cannot discover a
      // partially written asset before every chunk has completed.
      await storage.set(manifestKey(assetId), manifest);

      return toMetadata(manifest);
    } catch (error) {
      if (generation) {
        const committed = await storage.get(manifestKey(assetId)).catch(() => undefined);
        if (!isRecord(committed) || committed.generation !== generation) {
          await deleteGeneration(assetId, generation, chunkCount).catch(() => {});
        }
      }
      throw error;
    } finally {
      if (generation) inFlightGenerations.delete(`${assetId}:${generation}`);
      inFlightAssets.delete(assetId);
      source.fill(0);
    }
  }

  async function listAssets(): Promise<MusicAudioAssetMetadata[]> {
    const allKeys = await storage.keys();
    const prefix = MUSIC_AUDIO_ASSET_STORAGE_PREFIX;
    const manifests = allKeys.filter(
      (key) => key.startsWith(prefix) && key.endsWith(":manifest"),
    );

    const assets: MusicAudioAssetMetadata[] = [];

    for (const key of manifests) {
      const assetId = key.slice(prefix.length, -":manifest".length);
      assertAssetId(assetId);

      const manifest = await readManifest(assetId);
      if (manifest) assets.push(toMetadata(manifest));
    }

    return assets.sort(
      (left, right) =>
        left.createdAt - right.createdAt || left.id.localeCompare(right.id),
    );
  }

  async function deleteAsset(assetId: string): Promise<boolean> {
    assertAssetId(assetId);

    if (inFlightAssets.has(assetId)) {
      throw new Error("Cannot delete an audio asset while it is being written.");
    }

    const manifest = await readManifest(assetId);
    if (!manifest) return false;

    // Remove the commit marker first. A crash during cleanup leaves only
    // undiscoverable chunks, which cleanupOrphanedChunks can safely remove.
    await storage.del(manifestKey(assetId));

    const prefix = `${MUSIC_AUDIO_ASSET_STORAGE_PREFIX}${assetId}:generation:`;
    const allKeys = await storage.keys();

    for (const key of allKeys) {
      if (key.startsWith(prefix)) await storage.del(key);
    }

    return true;
  }

  async function cleanupOrphanedChunks(): Promise<number> {
    const allKeys = await storage.keys();
    const pattern =
      /^katz-studio:music-audio:v1:([A-Za-z0-9_-]{1,128}):generation:([A-Za-z0-9_-]{1,128}):chunk:(0|[1-9][0-9]*)$/;

    let removed = 0;
    const manifestCache = new Map<string, StoredManifest | null>();

    for (const key of allKeys) {
      const match = pattern.exec(key);
      if (!match) continue;

      const [, assetId, generation, rawIndex] = match;
      const index = Number(rawIndex);

      if (inFlightGenerations.has(`${assetId}:${generation}`)) continue;

      if (!manifestCache.has(assetId)) {
        manifestCache.set(assetId, await readManifest(assetId));
      }

      const manifest = manifestCache.get(assetId);
      if (
        manifest?.generation === generation &&
        index < manifest.chunkCount
      ) {
        continue;
      }

      await storage.del(key);
      removed++;
    }

    return removed;
  }

  async function migrateToEncrypted(
    vault: MusicAudioAssetVault,
  ): Promise<number> {
    if (!vault) throw new Error("An unlocked Music Studio vault is required.");

    const assets = await listAssets();
    let migrated = 0;

    for (const asset of assets) {
      if (inFlightAssets.has(asset.id)) {
        throw new Error(`Audio asset ${asset.id} is currently busy.`);
      }

      const oldManifest = await readManifest(asset.id);
      if (!oldManifest || oldManifest.encrypted) continue;

      inFlightAssets.add(asset.id);
      let newGeneration = "";

      try {
        const bytes = await readAssetBytes(asset.id, {}, true);
        try {
          newGeneration = createId();
          assertGeneration(newGeneration);
          inFlightGenerations.add(`${asset.id}:${newGeneration}`);

          const lengths = await writeGeneration(
            asset.id,
            newGeneration,
            bytes,
            oldManifest.chunkCount,
            vault,
          );

          const nextManifest: StoredManifest = {
            ...oldManifest,
            generation: newGeneration,
            chunkByteLengths: lengths,
            encrypted: true,
          };

          await storage.set(manifestKey(asset.id), nextManifest);
          migrated++;

          // Do not report migration as successful until the old plaintext
          // generation has been deleted. A failure remains visible to the caller.
          await deleteGeneration(
            asset.id,
            oldManifest.generation,
            oldManifest.chunkCount,
          );
        } finally {
          bytes.fill(0);
        }
      } catch (error) {
        if (newGeneration) {
          const current = await readManifest(asset.id).catch(() => null);
          if (current?.generation !== newGeneration) {
            await deleteGeneration(
              asset.id,
              newGeneration,
              oldManifest.chunkCount,
            ).catch(() => {});
          }
        }
        throw error;
      } finally {
        if (newGeneration) {
          inFlightGenerations.delete(`${asset.id}:${newGeneration}`);
        }
        inFlightAssets.delete(asset.id);
      }
    }

    return migrated;
  }

  return Object.freeze({
    putAsset,
    getAssetBytes,
    listAssets,
    deleteAsset,
    cleanupOrphanedChunks,
    migrateToEncrypted,
  });
}
