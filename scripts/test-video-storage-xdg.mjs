import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  migrateLegacyVideoStorage,
  resolveVideoStorageRoot,
} from "../server/video-storage.mjs";

let passed = 0;

function test(name, callback) {
  callback();
  passed += 1;
  console.log(`PASS ${passed}: ${name}`);
}

const temporaryRoot = mkdtempSync(
  path.join(os.tmpdir(), "katz-video-xdg-test-"),
);

try {
  test("Linux defaults to the XDG data directory", () => {
    assert.equal(
      resolveVideoStorageRoot({
        platform: "linux",
        home: "/home/test-user",
        env: {},
      }),
      "/home/test-user/.local/share/katz-studio/video-studio",
    );
  });

  test("Absolute XDG_DATA_HOME override is honored", () => {
    assert.equal(
      resolveVideoStorageRoot({
        platform: "linux",
        home: "/home/test-user",
        env: { XDG_DATA_HOME: "/mnt/user-data" },
      }),
      "/mnt/user-data/katz-studio/video-studio",
    );
  });

  test("Empty or relative XDG_DATA_HOME falls back to the default", () => {
    for (const value of ["", "relative-data", "../relative-data"]) {
      assert.equal(
        resolveVideoStorageRoot({
          platform: "linux",
          home: "/home/test-user",
          env: { XDG_DATA_HOME: value },
        }),
        "/home/test-user/.local/share/katz-studio/video-studio",
      );
    }
  });

  test("Windows and macOS retain the previous storage location", () => {
    for (const platform of ["win32", "darwin"]) {
      assert.equal(
        resolveVideoStorageRoot({
          platform,
          home: "/home/test-user",
          env: { XDG_DATA_HOME: "/mnt/data" },
        }),
        "/home/test-user/.katz-studio/video-studio",
      );
    }
  });

  const legacyRoot = path.join(
    temporaryRoot,
    "home",
    ".katz-studio",
    "video-studio",
  );
  const destinationRoot = resolveVideoStorageRoot({
    platform: "linux",
    home: path.join(temporaryRoot, "home"),
    env: {},
  });

  mkdirSync(path.join(legacyRoot, "media"), { recursive: true });
  mkdirSync(path.join(legacyRoot, "projects"), { recursive: true });
  mkdirSync(path.join(legacyRoot, "exports"), { recursive: true });

  writeFileSync(
    path.join(legacyRoot, "media", "existing-video.mp4"),
    "existing-video-content",
  );
  writeFileSync(
    path.join(legacyRoot, "media.json"),
    '[{"id":"existing-asset"}]',
  );
  writeFileSync(
    path.join(legacyRoot, "projects", "autosave.json"),
    '{"name":"legacy project"}',
  );
  writeFileSync(
    path.join(legacyRoot, "exports", "render.mp4"),
    "existing-export-content",
  );

  const externalFile = path.join(temporaryRoot, "external-file");
  writeFileSync(externalFile, "external");
  symlinkSync(
    externalFile,
    path.join(legacyRoot, "media", "external-link"),
  );

  mkdirSync(path.join(destinationRoot, "projects"), { recursive: true });
  writeFileSync(
    path.join(destinationRoot, "projects", "autosave.json"),
    '{"name":"newer destination project"}',
  );

  test("Legacy media, index and exports migrate into XDG data", () => {
    assert.equal(
      migrateLegacyVideoStorage({ legacyRoot, destinationRoot }),
      true,
    );

    assert.equal(
      readFileSync(
        path.join(destinationRoot, "media", "existing-video.mp4"),
        "utf8",
      ),
      "existing-video-content",
    );
    assert.equal(
      readFileSync(path.join(destinationRoot, "media.json"), "utf8"),
      '[{"id":"existing-asset"}]',
    );
    assert.equal(
      readFileSync(
        path.join(destinationRoot, "exports", "render.mp4"),
        "utf8",
      ),
      "existing-export-content",
    );
  });

  test("Existing destination files are never overwritten", () => {
    assert.equal(
      readFileSync(
        path.join(destinationRoot, "projects", "autosave.json"),
        "utf8",
      ),
      '{"name":"newer destination project"}',
    );
  });

  test("Legacy source remains intact and symlinks are not copied", () => {
    assert.equal(
      readFileSync(
        path.join(legacyRoot, "media", "existing-video.mp4"),
        "utf8",
      ),
      "existing-video-content",
    );
    assert.ok(
      existsSync(path.join(legacyRoot, "projects", "autosave.json")),
    );
    assert.ok(
      !existsSync(path.join(destinationRoot, "media", "external-link")),
    );
  });

  test("Migration is safe to run more than once", () => {
    assert.equal(
      migrateLegacyVideoStorage({ legacyRoot, destinationRoot }),
      true,
    );
    assert.equal(
      readFileSync(
        path.join(destinationRoot, "projects", "autosave.json"),
        "utf8",
      ),
      '{"name":"newer destination project"}',
    );
  });

  test("Missing legacy directory does not create or alter data", () => {
    assert.equal(
      migrateLegacyVideoStorage({
        legacyRoot: path.join(temporaryRoot, "missing"),
        destinationRoot: path.join(temporaryRoot, "unused-destination"),
      }),
      false,
    );
    assert.ok(!existsSync(path.join(temporaryRoot, "unused-destination")));
  });

  console.log(`\n${passed} Video XDG tests passed; 0 failed.`);
} finally {
  rmSync(temporaryRoot, { recursive: true, force: true });
}
