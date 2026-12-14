import { del as idbDel, get as idbGet, keys as idbKeys, set as idbSet } from "idb-keyval";
import type { StudioModuleId } from "../modules/registry";

export type ModuleBrowserBackupEntry = {
  path: string;
  contents: string;
};

const MUSIC_AUDIO_PREFIX = "katz-studio:music-audio:v1:";

const LOCAL_STORAGE_KEYS: Record<StudioModuleId, readonly string[]> = {
  drawing: [],
  animating: [
    "katz-studio.animationProject",
    "katz-studio.animationProject.recovery.v1",
  ],
  video: ["katz-studio.video.custom-export-presets.v1"],
  music: [
    "katz-studio.music-studio-preferences.v1",
    "katz-studio.music-project.v1",
    "katz-studio.music-project.recovery.v1",
    "katz-studio.music-project.saved-at.v1",
  ],
};

function isModuleIndexedDbKey(moduleId: StudioModuleId, key: string): boolean {
  switch (moduleId) {
    case "drawing":
      return key === "katz-studio:active-project:v1" ||
        key === "kitecanvas:active-project:v1" ||
        key === "katz-studio:active-project:recovery:v1";
    case "animating":
      return key === "katz-studio.animationProject" ||
        key === "katz-studio.animationProject.recovery.v1";
    case "video":
      return false;
    case "music":
      return key === "katz-studio.music-project.recovery.v1" ||
        key.startsWith(MUSIC_AUDIO_PREFIX);
  }
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  const step = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += step) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + step));
  }
  return btoa(binary);
}

function toOwnedArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

async function encodeValue(
  value: unknown,
  seen: WeakSet<object> = new WeakSet(),
): Promise<unknown> {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return value;
  }

  if (typeof value === "number") {
    if (Number.isNaN(value)) return { $katzStudioBackup: "Number", value: "NaN" };
    if (value === Infinity) return { $katzStudioBackup: "Number", value: "Infinity" };
    if (value === -Infinity) return { $katzStudioBackup: "Number", value: "-Infinity" };
    if (Object.is(value, -0)) return { $katzStudioBackup: "Number", value: "-0" };
    return value;
  }

  if (typeof value === "undefined") {
    return { $katzStudioBackup: "Undefined" };
  }

  if (typeof value === "bigint") {
    return { $katzStudioBackup: "BigInt", value: value.toString() };
  }

  if (typeof value === "function" || typeof value === "symbol") {
    throw new Error("A project contains a value that cannot be backed up safely.");
  }

  const object = value as object;
  if (seen.has(object)) {
    throw new Error("A project contains a circular reference that cannot be backed up safely.");
  }
  seen.add(object);

  try {
    if (value instanceof Date) {
      return { $katzStudioBackup: "Date", value: value.toISOString() };
    }

    if (value instanceof ArrayBuffer) {
      return {
        $katzStudioBackup: "ArrayBuffer",
        value: toBase64(new Uint8Array(value)),
      };
    }

    if (ArrayBuffer.isView(value)) {
      const view = value as ArrayBufferView;
      const bytes = new Uint8Array(view.buffer, view.byteOffset, view.byteLength);

      if (value instanceof DataView) {
        return { $katzStudioBackup: "DataView", value: toBase64(bytes) };
      }

      return {
        $katzStudioBackup: "TypedArray",
        name: (value as object).constructor.name,
        value: toBase64(bytes),
      };
    }

    if (typeof File !== "undefined" && value instanceof File) {
      return {
        $katzStudioBackup: "File",
        name: value.name,
        type: value.type,
        lastModified: value.lastModified,
        value: toBase64(new Uint8Array(await value.arrayBuffer())),
      };
    }

    if (value instanceof Blob) {
      return {
        $katzStudioBackup: "Blob",
        type: value.type,
        value: toBase64(new Uint8Array(await value.arrayBuffer())),
      };
    }

    if (Array.isArray(value)) {
      const values = [];
      for (const item of value) values.push(await encodeValue(item, seen));
      return { $katzStudioBackup: "Array", values };
    }

    if (value instanceof Map) {
      const entries = [];
      for (const [key, item] of value.entries()) {
        entries.push([
          await encodeValue(key, seen),
          await encodeValue(item, seen),
        ]);
      }
      return { $katzStudioBackup: "Map", entries };
    }

    if (value instanceof Set) {
      const values = [];
      for (const item of value.values()) values.push(await encodeValue(item, seen));
      return { $katzStudioBackup: "Set", values };
    }

    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new Error(
        `Unsupported stored project value: ${(value as object).constructor?.name ?? "unknown"}.`,
      );
    }

    const entries = [];
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      entries.push([key, await encodeValue(item, seen)]);
    }

    return {
      $katzStudioBackup: "Object",
      nullPrototype: prototype === null,
      entries,
    };
  } finally {
    seen.delete(object);
  }
}

export async function* collectModuleBrowserBackupEntries(
  moduleId: StudioModuleId,
): AsyncGenerator<ModuleBrowserBackupEntry> {
  const localEntries: Array<[string, string]> = [];

  for (const key of LOCAL_STORAGE_KEYS[moduleId]) {
    const value = window.localStorage.getItem(key);
    if (value !== null) localEntries.push([key, value]);
  }

  yield {
    path: "browser/localStorage.json",
    contents: JSON.stringify({
      format: "katz-studio-module-local-storage",
      schemaVersion: 1,
      moduleId,
      entries: localEntries,
    }),
  };

  const encoder = new TextEncoder();
  const allKeys = await idbKeys();

  for (const rawKey of allKeys) {
    if (
      typeof rawKey !== "string" ||
      !isModuleIndexedDbKey(moduleId, rawKey)
    ) {
      continue;
    }

    const value = await idbGet<unknown>(rawKey);
    const encodedValue = await encodeValue(value);
    const keyHex = Array.from(encoder.encode(rawKey), byte =>
      byte.toString(16).padStart(2, "0")
    ).join("");

    yield {
      path: `browser/indexeddb/${keyHex}.json`,
      contents: JSON.stringify({
        format: "katz-studio-module-indexeddb-record",
        schemaVersion: 1,
        moduleId,
        key: rawKey,
        value: encodedValue,
      }),
    };
  }
}

/** Used by the restore implementation to reconstruct structured IndexedDB values. */
export async function decodeModuleBackupValue(value: unknown): Promise<unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;

  const record = value as Record<string, unknown>;
  const kind = record.$katzStudioBackup;

  if (typeof kind !== "string") {
    const plain: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(record)) {
      plain[key] = await decodeModuleBackupValue(item);
    }
    return plain;
  }

  if (kind === "Undefined") return undefined;

  if (kind === "Number") {
    if (record.value === "NaN") return Number.NaN;
    if (record.value === "Infinity") return Infinity;
    if (record.value === "-Infinity") return -Infinity;
    if (record.value === "-0") return -0;
    throw new Error("Invalid encoded number in module backup.");
  }

  if (kind === "BigInt" && typeof record.value === "string") {
    return BigInt(record.value);
  }

  if (kind === "Date" && typeof record.value === "string") {
    return new Date(record.value);
  }

  if (kind === "Object" && Array.isArray(record.entries)) {
    const target = record.nullPrototype === true ? Object.create(null) : {};

    for (const pair of record.entries) {
      if (!Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== "string") {
        throw new Error("Invalid object entry in module backup.");
      }
      Object.defineProperty(target, pair[0], {
        configurable: true,
        enumerable: true,
        writable: true,
        value: await decodeModuleBackupValue(pair[1]),
      });
    }

    return target;
  }

  if (kind === "Array" && Array.isArray(record.values)) {
    const result = [];
    for (const item of record.values) result.push(await decodeModuleBackupValue(item));
    return result;
  }

  if (kind === "Map" && Array.isArray(record.entries)) {
    const result = new Map();

    for (const pair of record.entries) {
      if (!Array.isArray(pair) || pair.length !== 2) {
        throw new Error("Invalid Map in module backup.");
      }
      result.set(
        await decodeModuleBackupValue(pair[0]),
        await decodeModuleBackupValue(pair[1]),
      );
    }

    return result;
  }

  if (kind === "Set" && Array.isArray(record.values)) {
    const result = new Set();
    for (const item of record.values) result.add(await decodeModuleBackupValue(item));
    return result;
  }

  if (typeof record.value === "string") {
    const bytes = fromBase64(record.value);
    const ownedBuffer = toOwnedArrayBuffer(bytes);

    if (kind === "ArrayBuffer") return ownedBuffer;
    if (kind === "DataView") return new DataView(ownedBuffer);
    if (kind === "Blob") {
      return new Blob([ownedBuffer], {
        type: typeof record.type === "string" ? record.type : "",
      });
    }
    if (kind === "File") {
      return new File(
        [ownedBuffer],
        typeof record.name === "string" ? record.name : "backup-file",
        {
          type: typeof record.type === "string" ? record.type : "",
          lastModified: typeof record.lastModified === "number"
            ? record.lastModified
            : 0,
        },
      );
    }
    if (kind === "TypedArray" && typeof record.name === "string") {
      const allowedTypedArrays = new Set([
        "Int8Array",
        "Uint8Array",
        "Uint8ClampedArray",
        "Int16Array",
        "Uint16Array",
        "Int32Array",
        "Uint32Array",
        "Float32Array",
        "Float64Array",
        "BigInt64Array",
        "BigUint64Array",
      ]);

      if (!allowedTypedArrays.has(record.name)) {
        throw new Error("Unsupported typed array in module backup.");
      }

      const constructors = globalThis as unknown as Record<string, unknown>;
      const Constructor = constructors[record.name];

      if (typeof Constructor === "function") {
        return new (Constructor as new (buffer: ArrayBuffer) => ArrayBufferView)(
          ownedBuffer,
        );
      }
    }
  }

  throw new Error("Unsupported or malformed value in module backup.");
}


type ModuleBackupEntryReader = (
  relativePath: string,
) => Promise<{ contents: string }>;

type ParsedIndexedDbBackupRecord = {
  key: string;
  value: unknown;
};

function isBackupRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isAllowedLocalStorageKey(
  moduleId: StudioModuleId,
  key: string,
): boolean {
  return LOCAL_STORAGE_KEYS[moduleId].includes(key);
}

function encodeIndexedDbKey(key: string): string {
  return Array.from(new TextEncoder().encode(key), byte =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}

function parseLocalStorageBackup(
  moduleId: StudioModuleId,
  contents: string,
): Map<string, string> {
  const snapshot: unknown = JSON.parse(contents);

  if (
    !isBackupRecord(snapshot) ||
    snapshot.format !== "katz-studio-module-local-storage" ||
    snapshot.schemaVersion !== 1 ||
    snapshot.moduleId !== moduleId ||
    !Array.isArray(snapshot.entries) ||
    snapshot.entries.length > 1000
  ) {
    throw new Error("The module localStorage backup has an invalid format.");
  }

  const result = new Map<string, string>();

  for (const pair of snapshot.entries) {
    if (
      !Array.isArray(pair) ||
      pair.length !== 2 ||
      typeof pair[0] !== "string" ||
      typeof pair[1] !== "string" ||
      !isAllowedLocalStorageKey(moduleId, pair[0]) ||
      pair[1].length > 32 * 1024 * 1024 ||
      result.has(pair[0])
    ) {
      throw new Error("The module localStorage backup contains an invalid entry.");
    }

    result.set(pair[0], pair[1]);
  }

  return result;
}

async function parseIndexedDbBackupRecord(
  moduleId: StudioModuleId,
  relativePath: string,
  contents: string,
): Promise<ParsedIndexedDbBackupRecord> {
  if (!/^browser\/indexeddb\/[a-f0-9]+\.json$/.test(relativePath)) {
    throw new Error("The IndexedDB backup path is invalid.");
  }

  const record: unknown = JSON.parse(contents);

  if (
    !isBackupRecord(record) ||
    record.format !== "katz-studio-module-indexeddb-record" ||
    record.schemaVersion !== 1 ||
    record.moduleId !== moduleId ||
    typeof record.key !== "string" ||
    !isModuleIndexedDbKey(moduleId, record.key) ||
    !("value" in record)
  ) {
    throw new Error("The IndexedDB backup record is invalid for this module.");
  }

  if (
    relativePath !==
    `browser/indexeddb/${encodeIndexedDbKey(record.key)}.json`
  ) {
    throw new Error("The IndexedDB key does not match its backup filename.");
  }

  return {
    key: record.key,
    value: await decodeModuleBackupValue(record.value),
  };
}

/**
 * Validates every browser backup entry before changing any live storage.
 * Only one IndexedDB record is decoded at a time.
 */
export async function validateModuleBrowserBackupEntries(
  moduleId: StudioModuleId,
  paths: string[],
  readEntry: ModuleBackupEntryReader,
): Promise<{ localStorageCount: number; indexedDbCount: number }> {
  if (!Array.isArray(paths) || paths.length < 1 || paths.length > 200_001) {
    throw new Error("The module backup has an invalid entry count.");
  }

  if (new Set(paths).size !== paths.length) {
    throw new Error("The module backup contains duplicate file paths.");
  }

  if (!paths.includes("browser/localStorage.json")) {
    throw new Error("The module localStorage snapshot is missing.");
  }

  const localStorageResult = await readEntry("browser/localStorage.json");
  const localEntries = parseLocalStorageBackup(
    moduleId,
    localStorageResult.contents,
  );

  const seenKeys = new Set<string>();
  let indexedDbCount = 0;

  for (const relativePath of paths) {
    if (relativePath === "browser/localStorage.json") continue;

    const entry = await readEntry(relativePath);
    const decoded = await parseIndexedDbBackupRecord(
      moduleId,
      relativePath,
      entry.contents,
    );

    if (seenKeys.has(decoded.key)) {
      throw new Error("The module backup contains duplicate IndexedDB keys.");
    }

    seenKeys.add(decoded.key);
    indexedDbCount++;
  }

  return {
    localStorageCount: localEntries.size,
    indexedDbCount,
  };
}

/**
 * Replaces only the selected module's own browser keys.
 * The caller must create a verified pre-restore backup first.
 */
export async function restoreModuleBrowserBackupEntries(
  moduleId: StudioModuleId,
  paths: string[],
  readEntry: ModuleBackupEntryReader,
): Promise<{ localStorageCount: number; indexedDbCount: number }> {
  const validated = await validateModuleBrowserBackupEntries(
    moduleId,
    paths,
    readEntry,
  );

  // Remove only keys owned by this module.
  const currentKeys = await idbKeys();

  for (const rawKey of currentKeys) {
    if (
      typeof rawKey === "string" &&
      isModuleIndexedDbKey(moduleId, rawKey)
    ) {
      await idbDel(rawKey);
    }
  }

  // Restore one record at a time, so large Music libraries do not need
  // to be loaded into memory as a single collection.
  for (const relativePath of paths) {
    if (relativePath === "browser/localStorage.json") continue;

    const entry = await readEntry(relativePath);
    const decoded = await parseIndexedDbBackupRecord(
      moduleId,
      relativePath,
      entry.contents,
    );

    await idbSet(decoded.key, decoded.value);
  }

  const localResult = await readEntry("browser/localStorage.json");
  const localEntries = parseLocalStorageBackup(
    moduleId,
    localResult.contents,
  );

  for (const key of LOCAL_STORAGE_KEYS[moduleId]) {
    window.localStorage.removeItem(key);
  }

  for (const [key, value] of localEntries) {
    window.localStorage.setItem(key, value);
  }

  return validated;
}
