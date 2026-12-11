import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  configureLinuxXdgDirectories,
  resolveLinuxXdgDirectories,
} from "../electron/xdg-directories.mjs";

let passed = 0;

function test(name, callback) {
  callback();
  passed += 1;
  console.log(`PASS ${passed}: ${name}`);
}

const root = mkdtempSync(path.join(os.tmpdir(), "katz-xdg-test-"));

try {
  test("Linux defaults follow the XDG base directory specification", () => {
    const paths = resolveLinuxXdgDirectories({
      platform: "linux",
      home: "/home/test-user",
      env: {},
    });

    assert.equal(paths.configDir, "/home/test-user/.config/katz-studio");
    assert.equal(paths.dataDir, "/home/test-user/.local/share/katz-studio");
    assert.equal(paths.stateDir, "/home/test-user/.local/state/katz-studio");
    assert.equal(paths.cacheDir, "/home/test-user/.cache/katz-studio");
    assert.equal(
      paths.sessionDataDir,
      "/home/test-user/.local/share/katz-studio/session-data",
    );
  });

  test("Absolute XDG environment overrides are honored", () => {
    const paths = resolveLinuxXdgDirectories({
      platform: "linux",
      home: "/home/test-user",
      env: {
        XDG_CONFIG_HOME: "/mnt/config",
        XDG_DATA_HOME: "/mnt/data",
        XDG_STATE_HOME: "/mnt/state",
        XDG_CACHE_HOME: "/mnt/cache",
      },
    });

    assert.equal(paths.configDir, "/mnt/config/katz-studio");
    assert.equal(paths.dataDir, "/mnt/data/katz-studio");
    assert.equal(paths.stateDir, "/mnt/state/katz-studio");
    assert.equal(paths.cacheDir, "/mnt/cache/katz-studio");
  });

  test("Empty or relative XDG overrides fall back to specification defaults", () => {
    const paths = resolveLinuxXdgDirectories({
      platform: "linux",
      home: "/home/test-user",
      env: {
        XDG_CONFIG_HOME: "relative-config",
        XDG_DATA_HOME: "",
        XDG_STATE_HOME: "../relative-state",
        XDG_CACHE_HOME: "relative-cache",
      },
    });

    assert.equal(paths.configDir, "/home/test-user/.config/katz-studio");
    assert.equal(paths.dataDir, "/home/test-user/.local/share/katz-studio");
    assert.equal(paths.stateDir, "/home/test-user/.local/state/katz-studio");
    assert.equal(paths.cacheDir, "/home/test-user/.cache/katz-studio");
  });

  test("Non-Linux platforms are not redirected", () => {
    assert.equal(
      resolveLinuxXdgDirectories({
        platform: "win32",
        home: "/home/test-user",
        env: {},
      }),
      null,
    );
    assert.equal(
      resolveLinuxXdgDirectories({
        platform: "darwin",
        home: "/home/test-user",
        env: {},
      }),
      null,
    );
  });

  const legacyUserData = path.join(root, "legacy-user-data");
  const legacySessionData = legacyUserData;

  mkdirSync(path.join(legacyUserData, "Local Storage", "leveldb"), {
    recursive: true,
  });
  mkdirSync(path.join(legacyUserData, "IndexedDB", "project-store"), {
    recursive: true,
  });
  mkdirSync(path.join(legacyUserData, "Cache", "Cache_Data"), {
    recursive: true,
  });
  mkdirSync(path.join(legacyUserData, "Code Cache", "js"), {
    recursive: true,
  });
  mkdirSync(path.join(legacyUserData, "GPUCache"), {
    recursive: true,
  });

  writeFileSync(
    path.join(legacyUserData, "Local Storage", "leveldb", "000001.log"),
    "persistent-local-storage",
  );
  writeFileSync(
    path.join(legacyUserData, "IndexedDB", "project-store", "data"),
    "persistent-indexeddb",
  );
  writeFileSync(path.join(legacyUserData, "Cookies"), "persistent-cookies");
  writeFileSync(
    path.join(legacyUserData, "Cache", "Cache_Data", "cache-file"),
    "disposable-cache",
  );
  writeFileSync(
    path.join(legacyUserData, "Code Cache", "js", "cache-file"),
    "disposable-code-cache",
  );
  writeFileSync(
    path.join(legacyUserData, "GPUCache", "cache-file"),
    "disposable-gpu-cache",
  );
  writeFileSync(
    path.join(legacyUserData, "music-vault.v1.json"),
    "encrypted-vault-payload",
  );

  const xdgBases = {
    XDG_CONFIG_HOME: path.join(root, "xdg", "config"),
    XDG_DATA_HOME: path.join(root, "xdg", "data"),
    XDG_STATE_HOME: path.join(root, "xdg", "state"),
    XDG_CACHE_HOME: path.join(root, "xdg", "cache"),
  };

  const appPaths = {
    userData: legacyUserData,
    sessionData: legacySessionData,
  };
  const switches = new Map();

  const fakeApp = {
    getPath(name) {
      return appPaths[name];
    },
    setPath(name, value) {
      assert.ok(existsSync(value), `${name} directory must exist`);
      appPaths[name] = value;
    },
    commandLine: {
      hasSwitch(name) {
        return switches.has(name);
      },
      appendSwitch(name, value) {
        switches.set(name, value);
      },
    },
  };

  const configured = configureLinuxXdgDirectories(fakeApp, {
    platform: "linux",
    home: root,
    env: xdgBases,
    legacyUserDataPath: legacyUserData,
    legacySessionDataPath: legacySessionData,
  });

  test("Legacy Electron session storage migrates into XDG data", () => {
    assert.equal(
      readFileSync(
        path.join(
          configured.sessionDataDir,
          "Local Storage",
          "leveldb",
          "000001.log",
        ),
        "utf8",
      ),
      "persistent-local-storage",
    );

    assert.equal(
      readFileSync(
        path.join(
          configured.sessionDataDir,
          "IndexedDB",
          "project-store",
          "data",
        ),
        "utf8",
      ),
      "persistent-indexeddb",
    );

    assert.equal(
      readFileSync(path.join(configured.sessionDataDir, "Cookies"), "utf8"),
      "persistent-cookies",
    );
  });

  test("Encrypted vault migrates separately into XDG data", () => {
    assert.equal(
      readFileSync(configured.vaultFile, "utf8"),
      "encrypted-vault-payload",
    );
    assert.ok(existsSync(path.join(legacyUserData, "music-vault.v1.json")));
    assert.ok(!existsSync(
      path.join(configured.sessionDataDir, "music-vault.v1.json"),
    ));
  });

  test("Regenerable legacy Chromium caches are excluded from profile migration", () => {
    assert.ok(!existsSync(path.join(configured.sessionDataDir, "Cache")));
    assert.ok(!existsSync(path.join(configured.sessionDataDir, "Code Cache")));
    assert.ok(!existsSync(path.join(configured.sessionDataDir, "GPUCache")));
  });

  test("Configuration, state, logs and crash directories are created", () => {
    for (const directory of [
      configured.configDir,
      configured.dataDir,
      configured.stateDir,
      configured.cacheDir,
      configured.logsDir,
      configured.crashDumpsDir,
    ]) {
      assert.ok(existsSync(directory), `${directory} should exist`);
    }

    assert.equal(appPaths.userData, configured.configDir);
    assert.equal(appPaths.sessionData, configured.sessionDataDir);
  });

  test("Chromium disk cache is directed to XDG cache", () => {
    assert.equal(
      switches.get("disk-cache-dir"),
      configured.diskCacheDir,
    );
  });

  test("Migration does not overwrite existing destination files", () => {
    const destinationCookies = path.join(
      configured.sessionDataDir,
      "Cookies",
    );

    writeFileSync(destinationCookies, "newer-destination-cookies");
    writeFileSync(
      path.join(legacyUserData, "Cookies"),
      "older-legacy-cookies",
    );
    writeFileSync(configured.vaultFile, "newer-destination-vault");
    writeFileSync(
      path.join(legacyUserData, "music-vault.v1.json"),
      "older-legacy-vault",
    );

    configureLinuxXdgDirectories(fakeApp, {
      platform: "linux",
      home: root,
      env: xdgBases,
      legacyUserDataPath: legacyUserData,
      legacySessionDataPath: legacySessionData,
    });

    assert.equal(readFileSync(destinationCookies, "utf8"), "newer-destination-cookies");
    assert.equal(readFileSync(configured.vaultFile, "utf8"), "newer-destination-vault");
  });

  test("Legacy data remains available after migration", () => {
    assert.equal(
      readFileSync(
        path.join(legacyUserData, "Local Storage", "leveldb", "000001.log"),
        "utf8",
      ),
      "persistent-local-storage",
    );
    assert.equal(
      readFileSync(path.join(legacyUserData, "music-vault.v1.json"), "utf8"),
      "older-legacy-vault",
    );
  });

  console.log(`\n${passed} XDG directory tests passed; 0 failed.`);
} finally {
  rmSync(root, { recursive: true, force: true });
}
