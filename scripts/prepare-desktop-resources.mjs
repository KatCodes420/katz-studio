import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { homedir } from "node:os";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const output = path.join(root, "desktop-resources");
const binDir = path.join(output, "bin");
const licenseDir = path.join(output, "licenses");
const extension = process.platform === "win32" ? ".exe" : "";

fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(binDir, { recursive: true });
fs.mkdirSync(licenseDir, { recursive: true });

function locateBinary(packageName) {
  const result = require(packageName);
  if (typeof result !== "string" || !fs.existsSync(result)) {
    throw new Error(`${packageName} did not provide an installed executable.`);
  }
  return result;
}

function copyBinary(source, targetName, label) {
  const target = path.join(binDir, `${targetName}${extension}`);
  fs.copyFileSync(source, target);
  if (process.platform !== "win32") fs.chmodSync(target, 0o755);

  const license = `${source}.LICENSE`;
  const readme = `${source}.README`;
  for (const [from, to] of [
    [license, `${label}-LICENSE.txt`],
    [readme, `${label}-BUILD-README.txt`]
  ]) {
    if (!fs.existsSync(from)) {
      throw new Error(`Missing required binary notice: ${from}`);
    }
    fs.copyFileSync(from, path.join(licenseDir, to));
  }

  const version = execFileSync(target, ["-version"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"]
  });

  return { target, version: version.trim() };
}

const ffmpegSource = locateBinary("ffmpeg-static");
const ffprobeSource = locateBinary("@derhuerst/ffprobe-static");

const ffmpeg = copyBinary(ffmpegSource, "ffmpeg", "FFmpeg");
const ffprobe = copyBinary(ffprobeSource, "ffprobe", "FFprobe");

const platformFolder = {
  linux: "linux",
  win32: "win32",
  darwin: "darwin",
}[process.platform];

if (!platformFolder) {
  throw new Error(`Unsupported VST3 host platform: ${process.platform}`);
}

const vst3BuildDir = path.join(root, "native", "vst3-host", "build");
const vst3Name = `katz-vst3-server${extension}`;
const vst3Candidates = process.platform === "win32"
  ? [
      path.join(vst3BuildDir, "Release", vst3Name),
      path.join(vst3BuildDir, vst3Name),
    ]
  : [path.join(vst3BuildDir, vst3Name)];

const vst3Source = vst3Candidates.find(candidate => fs.existsSync(candidate));
if (!vst3Source) {
  throw new Error(
    `VST3 host has not been built. Checked: ${vst3Candidates.join(", ")}`
  );
}

const vst3BinDir = path.join(output, platformFolder, "bin");
fs.mkdirSync(vst3BinDir, { recursive: true });
const vst3Target = path.join(
  vst3BinDir, `katz-vst3-server${extension}`
);
fs.copyFileSync(vst3Source, vst3Target);
if (process.platform !== "win32") fs.chmodSync(vst3Target, 0o755);

fs.copyFileSync(
  path.join(root, "LICENSE"),
  path.join(licenseDir, "KatZ-Studio-MIT.txt")
);

const vst3SdkRoot = process.env.VST3_SDK_ROOT ||
  path.join(homedir(), "src", "vst3sdk");
const vst3SdkLicense = path.join(vst3SdkRoot, "LICENSE.txt");
if (!fs.existsSync(vst3SdkLicense)) {
  throw new Error(`Missing Steinberg VST3 SDK licence: ${vst3SdkLicense}`);
}
fs.copyFileSync(
  vst3SdkLicense,
  path.join(licenseDir, "Steinberg-VST3-SDK-MIT.txt")
);

const packageJson = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
const ffmpegPackageVersion = packageJson.devDependencies?.["ffmpeg-static"] ?? "not recorded";
const ffprobePackageVersion = packageJson.devDependencies?.["@derhuerst/ffprobe-static"] ?? "not recorded";

const notices = `# KatZ Studio — third-party notices

## KatZ Studio

KatZ Studio is distributed under the MIT License. See
\`KatZ-Studio-MIT.txt\`.

## Steinberg VST3 SDK 3.8.1

The native VST3 host is built using the Steinberg VST3 SDK 3.8.1.
The SDK is licensed under the MIT License. Its original licence and
copyright notice are included as \`Steinberg-VST3-SDK-MIT.txt\`.

## FFmpeg

The bundled FFmpeg executable is a separate third-party component.
Package: \`ffmpeg-static@${ffmpegPackageVersion}\`

Detected build:
\`\`\`
${ffmpeg.version}
\`\`\`

The binary's accompanying licence and build information are included as
\`FFmpeg-LICENSE.txt\` and \`FFmpeg-BUILD-README.txt\`.

## FFprobe

The bundled FFprobe executable is a separate third-party component.
Package: \`@derhuerst/ffprobe-static@${ffprobePackageVersion}\`

Detected build:
\`\`\`
${ffprobe.version}
\`\`\`

The binary's accompanying licence and build information are included as
\`FFprobe-LICENSE.txt\` and \`FFprobe-BUILD-README.txt\`.

## Source and redistribution information

The FFmpeg project provides source downloads at
https://ffmpeg.org/download.html

The FFmpeg binary package and its platform-specific binary sources are
documented at https://www.npmjs.com/package/ffmpeg-static

The FFmpeg static Linux builds identify their licensing and build information
at https://www.johnvansickle.com/ffmpeg/

These notices preserve the licence and build files supplied with the binary
packages. They are not a substitute for verifying that the complete
corresponding source and any required build scripts for each distributed
binary are available under the applicable licence terms before publishing
a non-draft release.
`;

fs.writeFileSync(path.join(licenseDir, "THIRD_PARTY_NOTICES.md"), notices);
console.log("Prepared platform-specific FFmpeg and FFprobe resources.");
console.log(`Platform: ${process.platform}-${process.arch}`);
console.log(`Resources: ${output}`);
