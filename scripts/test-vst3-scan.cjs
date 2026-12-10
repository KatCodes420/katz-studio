const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");

(async () => {
  const {
    getDefaultVst3SearchPaths,
    scanVst3Plugins,
  } = await import("../electron/vst3-scanner.mjs");

  const root = await fs.mkdtemp(path.join(os.tmpdir(), "katz-vst3-scan-"));
  let passed = 0;
  const test = async (name, callback) => {
    await callback();
    passed += 1;
    process.stdout.write(`PASS ${passed}: ${name}\n`);
  };

  try {
    const alpha = path.join(root, "Vendor A", "Alpha.vst3");
    const beta = path.join(root, "Vendor B", "Beta.VST3");
    const hidden = path.join(root, ".cache", "Hidden.vst3");
    await Promise.all([
      fs.mkdir(alpha, { recursive: true }),
      fs.mkdir(beta, { recursive: true }),
      fs.mkdir(hidden, { recursive: true }),
      fs.mkdir(path.join(root, "Unrelated"), { recursive: true }),
    ]);

    const inspected = [];
    const fakeInspector = async bundlePath => {
      inspected.push(bundlePath);
      if (bundlePath === await fs.realpath(beta)) {
        throw new Error("Synthetic plugin load failure");
      }
      return {
        ok: true,
        module: "Alpha module",
        factoryVendor: "Factory vendor",
        classes: [
          {
            name: "Alpha Synth",
            vendor: "Alpha Audio",
            category: "Audio Module Class",
            version: "1.2.3",
            classId: "0123456789ABCDEF0123456789ABCDEF",
          },
          {
            name: "Alpha Controller",
            category: "Component Controller Class",
            classId: "FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF",
          },
        ],
      };
    };

    await test("Discovers nested bundles, deduplicates roots and continues after an inspection error", async () => {
      const result = await scanVst3Plugins([root, root], fakeInspector);
      assert.equal(result.ok, true);
      assert.equal(result.scanned, 2);
      assert.equal(result.plugins.length, 1);
      assert.equal(result.plugins[0].name, "Alpha Synth");
      assert.equal(result.plugins[0].vendor, "Alpha Audio");
      assert.equal(result.plugins[0].path, await fs.realpath(alpha));
      assert.equal(result.errors.length, 1);
      assert.match(result.errors[0].message, /Synthetic plugin load failure/);
      assert.equal(inspected.length, 2);
      assert.equal(inspected.includes(await fs.realpath(hidden)), false);
    });

    await test("Accepts a selected .vst3 bundle as the scan root", async () => {
      const result = await scanVst3Plugins([alpha], fakeInspector);
      assert.equal(result.scanned, 1);
      assert.equal(result.plugins.length, 1);
    });

    await test("Reports bundles without an audio class instead of listing them as loadable", async () => {
      const result = await scanVst3Plugins([alpha], async () => ({
        ok: true,
        classes: [{
          name: "Controller Only",
          category: "Component Controller Class",
          classId: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
        }],
      }));
      assert.equal(result.plugins.length, 0);
      assert.equal(result.errors.length, 1);
      assert.match(result.errors[0].message, /No VST3 audio effect or instrument class/);
    });

    await test("Provides standard Windows, macOS and Linux search locations", async () => {
      const win = getDefaultVst3SearchPaths("win32", "C:\\Users\\Tester", {
        CommonProgramFiles: "C:\\Program Files\\Common Files",
        "ProgramFiles(x86)": "C:\\Program Files (x86)",
      });
      assert.ok(win.includes("C:\\Program Files\\Common Files\\VST3"));
      assert.ok(win.includes("C:\\Program Files (x86)\\Common Files\\VST3"));

      const mac = getDefaultVst3SearchPaths("darwin", "/Users/tester", {});
      assert.ok(mac.includes("/Library/Audio/Plug-Ins/VST3"));
      assert.ok(mac.includes("/Users/tester/Library/Audio/Plug-Ins/VST3"));

      const linux = getDefaultVst3SearchPaths("linux", "/home/tester", {});
      assert.ok(linux.includes("/usr/lib/vst3"));
      assert.ok(linux.includes("/usr/local/lib/vst3"));
      assert.ok(linux.includes("/home/tester/.vst3"));
    });

    console.log(`\n${passed} VST3 scanner tests passed.`);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
