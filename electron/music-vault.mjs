import {
  createCipheriv,
  createDecipheriv,
  createPrivateKey,
  createPublicKey,
  decapsulate,
  encapsulate,
  generateKeyPairSync,
  hkdfSync,
  randomBytes,
  scrypt as scryptCallback,
} from "node:crypto";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback);

const VAULT_FORMAT = "katz-studio-music-vault";
const PROJECT_FORMAT = "katz-studio-encrypted-project";
const VERSION = 2;

const SCRYPT_N = 1 << 17;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_MAXMEM = 256 * 1024 * 1024;

const MAX_PLAINTEXT_BYTES = 160 * 1024 * 1024;
const MAX_ENVELOPE_BYTES = 220 * 1024 * 1024;

const PRIVATE_KEY_AAD = Buffer.from("katz-studio:music-vault:v2:private-key");
const PROJECT_AAD = Buffer.from("katz-studio:music-vault:v2:project");

const AUDIO_CHUNK_FORMAT = "katz-studio-encrypted-audio-chunk";
const AUDIO_CHUNK_VERSION = 1;
const MAX_AUDIO_CHUNK_BYTES = 4 * 1024 * 1024;
const MAX_AUDIO_CHUNKS = 16384;
const MAX_AUDIO_ENVELOPE_BYTES =
  Math.ceil(MAX_AUDIO_CHUNK_BYTES / 3) * 4 + 16 * 1024;
const AUDIO_CHUNK_KEY_INFO = Buffer.from(
  "katz-studio:music-vault:v2:audio-chunk-key:v1",
);
const AUDIO_CHUNK_AAD_PREFIX = Buffer.from(
  "katz-studio:music-vault:v2:audio-chunk:v1",
);

function assertPassphrase(passphrase) {
  if (
    typeof passphrase !== "string" ||
    passphrase.length < 12 ||
    Buffer.byteLength(passphrase, "utf8") > 1024
  ) {
    throw new Error("Use a passphrase between 12 and 1024 characters.");
  }
}

function decodeBase64(value, label, maxBytes) {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.length > Math.ceil(maxBytes / 3) * 4 + 8 ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(value) ||
    value.length % 4 !== 0
  ) {
    throw new Error(`Invalid ${label} in encrypted data.`);
  }

  const decoded = Buffer.from(value, "base64");
  if (decoded.length > maxBytes || decoded.toString("base64") !== value) {
    throw new Error(`Invalid ${label} in encrypted data.`);
  }
  return decoded;
}

function validateAudioChunkCoordinates(assetId, chunkIndex, chunkCount) {
  if (
    typeof assetId !== "string" ||
    !/^[A-Za-z0-9_-]{1,128}$/.test(assetId)
  ) {
    throw new Error("Invalid audio asset ID.");
  }

  if (
    !Number.isSafeInteger(chunkCount) ||
    chunkCount < 1 ||
    chunkCount > MAX_AUDIO_CHUNKS ||
    !Number.isSafeInteger(chunkIndex) ||
    chunkIndex < 0 ||
    chunkIndex >= chunkCount
  ) {
    throw new Error("Invalid audio chunk position.");
  }
}

function createAudioChunkAad(assetId, chunkIndex, chunkCount) {
  return Buffer.concat([
    AUDIO_CHUNK_AAD_PREFIX,
    Buffer.from(
      `\0${assetId}\0${chunkIndex}\0${chunkCount}`,
      "utf8",
    ),
  ]);
}

async function deriveWrappingKey(passphrase, salt) {
  return scrypt(passphrase, salt, 32, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
    maxmem: SCRYPT_MAXMEM,
  });
}

function encryptAesGcm(key, plaintext, aad) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  cipher.setAAD(aad);

  const ciphertext = Buffer.concat([
    cipher.update(plaintext),
    cipher.final(),
  ]);

  return {
    nonce: nonce.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    ciphertext: ciphertext.toString("base64"),
  };
}

function decryptAesGcm(key, encrypted, aad) {
  const nonce = decodeBase64(encrypted.nonce, "nonce", 12);
  const tag = decodeBase64(encrypted.tag, "authentication tag", 16);
  const ciphertext = decodeBase64(
    encrypted.ciphertext,
    "ciphertext",
    MAX_PLAINTEXT_BYTES,
  );

  if (nonce.length !== 12 || tag.length !== 16) {
    throw new Error("Invalid encrypted data.");
  }

  const decipher = createDecipheriv("aes-256-gcm", key, nonce);
  decipher.setAAD(aad);
  decipher.setAuthTag(tag);

  return Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
}

function validateStore(store) {
  if (
    !store ||
    typeof store !== "object" ||
    store.format !== VAULT_FORMAT ||
    store.version !== VERSION ||
    store.kem !== "ML-KEM-1024" ||
    store.kdf?.name !== "scrypt" ||
    store.kdf.N !== SCRYPT_N ||
    store.kdf.r !== SCRYPT_R ||
    store.kdf.p !== SCRYPT_P ||
    store.wrap?.cipher !== "AES-256-GCM" ||
    !store.publicKey ||
    typeof store.publicKey !== "object"
  ) {
    throw new Error("The Music Studio vault file is invalid or unsupported.");
  }
}

function getValidatedMlKemPublicKey(privateKey, publicJwk) {
  let derivedPublicKey;
  let storedPublicKey;

  try {
    derivedPublicKey = createPublicKey(privateKey);
    storedPublicKey = createPublicKey({
      key: publicJwk,
      format: "jwk",
    });
  } catch {
    throw new Error("The vault contains an invalid ML-KEM-1024 key pair.");
  }

  if (
    derivedPublicKey.asymmetricKeyType !== "ml-kem-1024" ||
    storedPublicKey.asymmetricKeyType !== "ml-kem-1024"
  ) {
    throw new Error("The vault contains an invalid ML-KEM-1024 key pair.");
  }

  const derivedJwk = derivedPublicKey.export({ format: "jwk" });
  const storedJwk = storedPublicKey.export({ format: "jwk" });

  if (
    derivedJwk.kty !== storedJwk.kty ||
    derivedJwk.alg !== storedJwk.alg ||
    derivedJwk.pub !== storedJwk.pub
  ) {
    throw new Error("The vault public and private keys do not match.");
  }

  return derivedPublicKey;
}

export function createMusicVault({ vaultFilePath }) {
  if (typeof vaultFilePath !== "string" || !vaultFilePath) {
    throw new Error("A vault storage path is required.");
  }

  let unlockedPrivateKey = null;

  async function readStore() {
    let serialized;
    try {
      serialized = await readFile(vaultFilePath, "utf8");
    } catch (error) {
      if (error?.code === "ENOENT") return null;
      throw error;
    }

    let store;
    try {
      store = JSON.parse(serialized);
    } catch {
      throw new Error("The Music Studio vault file is damaged.");
    }

    validateStore(store);
    return store;
  }

  async function writeStore(store) {
    const directory = path.dirname(vaultFilePath);
    await mkdir(directory, { recursive: true });

    const temporaryPath =
      `${vaultFilePath}.${process.pid}.${randomBytes(8).toString("hex")}.tmp`;

    try {
      await writeFile(temporaryPath, JSON.stringify(store), {
        encoding: "utf8",
        mode: 0o600,
        flag: "wx",
      });
      await rename(temporaryPath, vaultFilePath);
    } catch (error) {
      const { unlink } = await import("node:fs/promises");
      await unlink(temporaryPath).catch(() => {});
      throw error;
    }
  }

  async function getStatus() {
    const store = await readStore();
    return {
      configured: Boolean(store),
      unlocked: Boolean(unlockedPrivateKey),
      algorithms: store
        ? {
            kem: "ML-KEM-1024",
            kdf: "HKDF-SHA-512",
            cipher: "AES-256-GCM",
            passphraseKdf: "scrypt",
          }
        : null,
    };
  }

  async function setup(passphrase) {
    assertPassphrase(passphrase);

    if (await readStore()) {
      throw new Error("A Music Studio vault already exists.");
    }

    const { publicKey, privateKey } = generateKeyPairSync("ml-kem-1024");
    const privateJwk = privateKey.export({ format: "jwk" });
    const plaintext = Buffer.from(JSON.stringify(privateJwk), "utf8");
    const salt = randomBytes(16);
    const wrappingKey = await deriveWrappingKey(passphrase, salt);

    try {
      const encryptedPrivateKey = encryptAesGcm(
        wrappingKey,
        plaintext,
        PRIVATE_KEY_AAD,
      );

      const store = {
        format: VAULT_FORMAT,
        version: VERSION,
        kem: "ML-KEM-1024",
        publicKey: publicKey.export({ format: "jwk" }),
        kdf: {
          name: "scrypt",
          N: SCRYPT_N,
          r: SCRYPT_R,
          p: SCRYPT_P,
          salt: salt.toString("base64"),
        },
        wrap: {
          cipher: "AES-256-GCM",
          ...encryptedPrivateKey,
        },
      };

      await writeStore(store);
      unlockedPrivateKey = privateKey;
    } finally {
      wrappingKey.fill(0);
      plaintext.fill(0);
    }

    return getStatus();
  }

  async function unlock(passphrase) {
    assertPassphrase(passphrase);

    const store = await readStore();
    if (!store) throw new Error("No Music Studio vault has been configured.");

    const salt = decodeBase64(store.kdf.salt, "passphrase salt", 16);
    if (salt.length !== 16) throw new Error("Invalid vault salt.");

    const wrappingKey = await deriveWrappingKey(passphrase, salt);
    let plaintext;

    try {
      plaintext = decryptAesGcm(
        wrappingKey,
        store.wrap,
        PRIVATE_KEY_AAD,
      );

      const privateJwk = JSON.parse(plaintext.toString("utf8"));
      const recoveredPrivateKey = createPrivateKey({
        key: privateJwk,
        format: "jwk",
      });

      getValidatedMlKemPublicKey(recoveredPrivateKey, store.publicKey);
      unlockedPrivateKey = recoveredPrivateKey;
    } catch {
      unlockedPrivateKey = null;
      throw new Error("Incorrect passphrase or damaged vault.");
    } finally {
      wrappingKey.fill(0);
      plaintext?.fill(0);
    }

    return getStatus();
  }

  function lock() {
    unlockedPrivateKey = null;
    return { configured: true, unlocked: false };
  }

  async function encryptAudioChunk(
    assetId,
    chunkIndex,
    chunkCount,
    bytes,
  ) {
    if (!unlockedPrivateKey) {
      throw new Error("Unlock the Music Studio vault before encrypting audio assets.");
    }

    validateAudioChunkCoordinates(assetId, chunkIndex, chunkCount);

    if (
      !(bytes instanceof Uint8Array) ||
      bytes.byteLength < 1 ||
      bytes.byteLength > MAX_AUDIO_CHUNK_BYTES
    ) {
      throw new Error("Audio chunks must contain between 1 byte and 4 MiB.");
    }

    const input = Buffer.from(bytes);
    let sharedSecret;
    let key;

    try {
      const store = await readStore();
      if (!store) throw new Error("No Music Studio vault has been configured.");

      const publicKey = getValidatedMlKemPublicKey(
        unlockedPrivateKey,
        store.publicKey,
      );

      const encapsulated = encapsulate(publicKey);
      sharedSecret = Buffer.from(encapsulated.sharedKey);
      const salt = randomBytes(32);
      key = Buffer.from(hkdfSync(
        "sha512",
        sharedSecret,
        salt,
        AUDIO_CHUNK_KEY_INFO,
        32,
      ));

      const encrypted = encryptAesGcm(
        key,
        input,
        createAudioChunkAad(assetId, chunkIndex, chunkCount),
      );

      return JSON.stringify({
        format: AUDIO_CHUNK_FORMAT,
        version: AUDIO_CHUNK_VERSION,
        kem: "ML-KEM-1024",
        kdf: "HKDF-SHA-512",
        cipher: "AES-256-GCM",
        assetId,
        chunkIndex,
        chunkCount,
        encapsulation: Buffer.from(encapsulated.ciphertext).toString("base64"),
        salt: salt.toString("base64"),
        ...encrypted,
      });
    } finally {
      sharedSecret?.fill(0);
      key?.fill(0);
      input.fill(0);
    }
  }

  async function decryptAudioChunk(
    assetId,
    chunkIndex,
    chunkCount,
    serializedEnvelope,
  ) {
    if (!unlockedPrivateKey) {
      throw new Error("Unlock the Music Studio vault before decrypting audio assets.");
    }

    validateAudioChunkCoordinates(assetId, chunkIndex, chunkCount);

    if (
      typeof serializedEnvelope !== "string" ||
      Buffer.byteLength(serializedEnvelope, "utf8") > MAX_AUDIO_ENVELOPE_BYTES
    ) {
      throw new Error("Encrypted audio chunk is invalid or too large.");
    }

    let envelope;
    try {
      envelope = JSON.parse(serializedEnvelope);
    } catch {
      throw new Error("Encrypted audio chunk is not valid JSON.");
    }

    if (
      !envelope ||
      typeof envelope !== "object" ||
      envelope.format !== AUDIO_CHUNK_FORMAT ||
      envelope.version !== AUDIO_CHUNK_VERSION ||
      envelope.kem !== "ML-KEM-1024" ||
      envelope.kdf !== "HKDF-SHA-512" ||
      envelope.cipher !== "AES-256-GCM"
    ) {
      throw new Error("Unsupported or invalid encrypted audio chunk format.");
    }

    if (
      envelope.assetId !== assetId ||
      envelope.chunkIndex !== chunkIndex ||
      envelope.chunkCount !== chunkCount
    ) {
      throw new Error("Audio chunk metadata does not match the requested asset and position.");
    }

    const encapsulation = decodeBase64(
      envelope.encapsulation,
      "audio ML-KEM encapsulation",
      4096,
    );
    const salt = decodeBase64(envelope.salt, "audio HKDF salt", 32);
    if (salt.length !== 32) throw new Error("Invalid audio HKDF salt.");

    const ciphertext = decodeBase64(
      envelope.ciphertext,
      "audio ciphertext",
      MAX_AUDIO_CHUNK_BYTES,
    );
    if (!ciphertext.length) throw new Error("Audio chunk ciphertext is empty.");

    let sharedSecret;
    let key;
    let plaintext;

    try {
      sharedSecret = Buffer.from(
        decapsulate(unlockedPrivateKey, encapsulation),
      );
      key = Buffer.from(hkdfSync(
        "sha512",
        sharedSecret,
        salt,
        AUDIO_CHUNK_KEY_INFO,
        32,
      ));

      plaintext = decryptAesGcm(
        key,
        envelope,
        createAudioChunkAad(assetId, chunkIndex, chunkCount),
      );

      if (
        plaintext.length < 1 ||
        plaintext.length > MAX_AUDIO_CHUNK_BYTES
      ) {
        throw new Error("Decrypted audio chunk has an invalid size.");
      }

      return new Uint8Array(plaintext);
    } catch {
      throw new Error(
        "Audio chunk authentication failed: wrong key or modified data.",
      );
    } finally {
      plaintext?.fill(0);
      sharedSecret?.fill(0);
      key?.fill(0);
      ciphertext.fill(0);
    }
  }

  async function encryptText(plaintext) {
    if (!unlockedPrivateKey) {
      throw new Error("Unlock the Music Studio vault before encrypting projects.");
    }

    if (typeof plaintext !== "string") {
      throw new Error("Project content must be text.");
    }

    const input = Buffer.from(plaintext, "utf8");
    if (input.length > MAX_PLAINTEXT_BYTES) {
      throw new Error("Project exceeds the encryption size limit.");
    }

    const store = await readStore();
    if (!store) throw new Error("No Music Studio vault has been configured.");

    const publicKey = getValidatedMlKemPublicKey(
      unlockedPrivateKey,
      store.publicKey,
    );

    const encapsulated = encapsulate(publicKey);
    const sharedSecret = Buffer.from(encapsulated.sharedKey);
    const salt = randomBytes(32);
    const key = Buffer.from(hkdfSync(
      "sha512",
      sharedSecret,
      salt,
      Buffer.from("katz-studio:music-vault:v2:project-key"),
      32,
    ));

    try {
      const encrypted = encryptAesGcm(key, input, PROJECT_AAD);
      return JSON.stringify({
        format: PROJECT_FORMAT,
        version: VERSION,
        kem: "ML-KEM-1024",
        kdf: "HKDF-SHA-512",
        cipher: "AES-256-GCM",
        encapsulation: Buffer.from(encapsulated.ciphertext).toString("base64"),
        salt: salt.toString("base64"),
        ...encrypted,
      });
    } finally {
      sharedSecret.fill(0);
      key.fill(0);
      input.fill(0);
    }
  }

  async function decryptText(serializedEnvelope) {
    if (!unlockedPrivateKey) {
      throw new Error("Unlock the Music Studio vault before decrypting projects.");
    }

    if (
      typeof serializedEnvelope !== "string" ||
      Buffer.byteLength(serializedEnvelope, "utf8") > MAX_ENVELOPE_BYTES
    ) {
      throw new Error("Encrypted project is invalid or too large.");
    }

    let envelope;
    try {
      envelope = JSON.parse(serializedEnvelope);
    } catch {
      throw new Error("Encrypted project file is not valid JSON.");
    }

    if (
      !envelope ||
      typeof envelope !== "object" ||
      envelope.format !== PROJECT_FORMAT ||
      envelope.version !== VERSION ||
      envelope.kem !== "ML-KEM-1024" ||
      envelope.kdf !== "HKDF-SHA-512" ||
      envelope.cipher !== "AES-256-GCM"
    ) {
      throw new Error("Unsupported or invalid encrypted project format.");
    }

    const encapsulation = decodeBase64(
      envelope.encapsulation,
      "ML-KEM encapsulation",
      4096,
    );
    const salt = decodeBase64(envelope.salt, "HKDF salt", 32);
    if (salt.length !== 32) throw new Error("Invalid HKDF salt.");

    const sharedSecret = Buffer.from(
      decapsulate(unlockedPrivateKey, encapsulation),
    );
    const key = Buffer.from(hkdfSync(
      "sha512",
      sharedSecret,
      salt,
      Buffer.from("katz-studio:music-vault:v2:project-key"),
      32,
    ));

    try {
      const plaintext = decryptAesGcm(key, envelope, PROJECT_AAD);
      try {
        return plaintext.toString("utf8");
      } finally {
        plaintext.fill(0);
      }
    } catch {
      throw new Error("Project authentication failed: wrong key or modified file.");
    } finally {
      sharedSecret.fill(0);
      key.fill(0);
    }
  }


  async function exportBackup(destinationPath) {
    if (typeof destinationPath !== "string" || !destinationPath) {
      throw new Error("A backup destination is required.");
    }
    if (path.resolve(destinationPath) === path.resolve(vaultFilePath)) {
      throw new Error("Choose a separate file for the vault backup.");
    }

    const store = await readStore();
    if (!store) throw new Error("No Music Studio vault is configured.");

    await writeFile(destinationPath, JSON.stringify(store, null, 2), {
      encoding: "utf8",
      mode: 0o600,
    });
    return { ok: true };
  }

  async function restoreBackup(sourcePath) {
    if (typeof sourcePath !== "string" || !sourcePath) {
      throw new Error("A vault backup file is required.");
    }

    const info = await stat(sourcePath);
    if (info.size > 1024 * 1024) {
      throw new Error("The vault backup file is too large.");
    }

    let store;
    try {
      store = JSON.parse(await readFile(sourcePath, "utf8"));
    } catch {
      throw new Error("The selected vault backup is not valid JSON.");
    }

    validateStore(store);

    try {
      const publicKey = createPublicKey({
        key: store.publicKey,
        format: "jwk",
      });
      if (publicKey.asymmetricKeyType !== "ml-kem-1024") {
        throw new Error("Unexpected public key algorithm.");
      }
    } catch {
      throw new Error("The selected backup contains an invalid ML-KEM-1024 public key.");
    }

    await writeStore(store);
    unlockedPrivateKey = null;
    return getStatus();
  }

  return Object.freeze({
    getStatus,
    setup,
    unlock,
    lock,
    encryptText,
    decryptText,
    encryptAudioChunk,
    decryptAudioChunk,
    exportBackup,
    restoreBackup,
  });
}
