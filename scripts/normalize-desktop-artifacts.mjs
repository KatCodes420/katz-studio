import fs from "node:fs";
import path from "node:path";

const platform = process.argv[2];
const version = JSON.parse(fs.readFileSync("package.json", "utf8")).version;
const dir = path.resolve(process.env.KATZ_RELEASE_DIR || "release");

if (!fs.existsSync(dir)) throw new Error(`Missing output directory: ${dir}`);

const files = fs.readdirSync(dir);
const select = ext => files.filter(name =>
  name.toLowerCase().endsWith(ext.toLowerCase()) &&
  fs.statSync(path.join(dir, name)).isFile()
);

let renames;

if (platform === "linux-x64") {
  const found = select(".AppImage");
  if (found.length !== 1) throw new Error(`Expected one AppImage; found ${found.length}.`);
  renames = [[found[0], `KatZ.Studio-${version}.AppImage`]];
} else if (platform === "windows-x64") {
  const found = select(".exe");
  if (found.length !== 2) throw new Error(`Expected two Windows EXEs; found ${found.length}.`);

  const installers = found.filter(name => /setup/i.test(name));
  const portable = found.filter(name => !/setup/i.test(name));
  if (installers.length !== 1 || portable.length !== 1) {
    throw new Error(`Could not uniquely identify NSIS installer and portable EXE: ${found.join(", ")}`);
  }

  renames = [
    [installers[0], `KatZ.Studio.Setup.${version}.exe`],
    [portable[0], `KatZ.Studio.${version}.exe`],
  ];
} else if (platform === "macos-intel-x64" || platform === "macos-apple-silicon-arm64") {
  const found = select(".dmg");
  if (found.length !== 1) throw new Error(`Expected one macOS DMG; found ${found.length}.`);
  const arch = platform === "macos-intel-x64" ? "x64" : "arm64";
  renames = [[found[0], `KatZ.Studio-${version}-${arch}.dmg`]];
} else {
  throw new Error(`Unsupported desktop build identifier: ${platform}`);
}

for (const [source, target] of renames) {
  const from = path.join(dir, source);
  const to = path.join(dir, target);
  if (source !== target && fs.existsSync(to)) {
    throw new Error(`Refusing to overwrite existing artifact: ${target}`);
  }
  if (source !== target) fs.renameSync(from, to);
  console.log(`${source} -> ${target}`);
}
