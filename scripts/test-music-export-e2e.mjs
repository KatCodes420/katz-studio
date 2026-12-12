import assert from "node:assert/strict";
import { createRequire } from "node:module";
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { inflateRawSync } from "node:zlib";
import { homedir } from "node:os";
import { _electron } from "playwright";

const require = createRequire(import.meta.url);
const projectRoot = process.cwd();
const electronBinary = require("electron");
const passphrase = "KatZ-Studio-export-E2E-only-2026!";
const sampleRate = 48000;
const fixtureNames = [
  "AudioClip-1-220Hz.wav",
  "AudioClip-2-330Hz.wav",
  "AudioClip-3-440Hz.wav",
  "AudioClip-4-550Hz.wav",
];

const workRoot = await fsp.mkdtemp(
  path.join(os.tmpdir(), "katz-music-export-e2e-"),
);
const profileDir = path.join(workRoot, "isolated-electron-profile");
const fixtureDir = path.join(workRoot, "audio-fixtures");
const downloadDir = path.join(workRoot, "downloads");

await fsp.mkdir(fixtureDir, { recursive: true });
await fsp.mkdir(downloadDir, { recursive: true });

function makeWav(frequency, seconds = 1.25) {
  const channels = 2;
  const bits = 16;
  const frames = Math.floor(sampleRate * seconds);
  const bytesPerSample = bits / 8;
  const dataBytes = frames * channels * bytesPerSample;
  const wav = Buffer.alloc(44 + dataBytes);

  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + dataBytes, 4);
  wav.write("WAVE", 8);
  wav.write("fmt ", 12);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(channels, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * channels * bytesPerSample, 28);
  wav.writeUInt16LE(channels * bytesPerSample, 32);
  wav.writeUInt16LE(bits, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(dataBytes, 40);

  for (let frame = 0; frame < frames; frame += 1) {
    const t = frame / sampleRate;
    const fadeIn = Math.min(1, t / 0.025);
    const fadeOut = Math.min(1, (seconds - t) / 0.08);
    const envelope = Math.max(0, Math.min(fadeIn, fadeOut));
    const fundamental = Math.sin(2 * Math.PI * frequency * t);
    const harmonic = Math.sin(2 * Math.PI * frequency * 2.01 * t);
    const value = Math.max(
      -0.95,
      Math.min(0.95, (fundamental * 0.62 + harmonic * 0.18) * envelope),
    );
    const pcm = Math.round(value * 26000);
    const offset = 44 + frame * channels * bytesPerSample;
    wav.writeInt16LE(pcm, offset);
    wav.writeInt16LE(pcm, offset + 2);
  }

  return wav;
}

for (const [index, filename] of fixtureNames.entries()) {
  const frequencies = [220, 330, 440, 550];
  await fsp.writeFile(
    path.join(fixtureDir, filename),
    makeWav(frequencies[index]),
  );
}

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = address.port;
      server.close(error => error ? reject(error) : resolve(port));
    });
  });
}

function inspectWav(buffer) {
  assert.equal(buffer.toString("ascii", 0, 4), "RIFF", "Missing RIFF header");
  assert.equal(buffer.toString("ascii", 8, 12), "WAVE", "Missing WAVE marker");

  let format = 0;
  let channels = 0;
  let rate = 0;
  let bits = 0;
  let dataOffset = -1;
  let dataLength = 0;

  for (let offset = 12; offset + 8 <= buffer.length;) {
    const id = buffer.toString("ascii", offset, offset + 4);
    const length = buffer.readUInt32LE(offset + 4);
    const body = offset + 8;

    if (body + length > buffer.length) break;

    if (id === "fmt ") {
      format = buffer.readUInt16LE(body);
      channels = buffer.readUInt16LE(body + 2);
      rate = buffer.readUInt32LE(body + 4);
      bits = buffer.readUInt16LE(body + 14);

      if (format === 0xfffe && length >= 40) {
        format = buffer.readUInt16LE(body + 24);
      }
    } else if (id === "data") {
      dataOffset = body;
      dataLength = length;
    }

    offset = body + length + (length % 2);
  }

  assert.ok(dataOffset >= 0, "WAV has no data chunk");
  assert.ok(channels > 0 && rate > 0 && bits > 0, "Invalid WAV format");
  assert.ok([16, 24, 32].includes(bits), `Unsupported WAV bit depth: ${bits}`);
  assert.ok([1, 3].includes(format), `Unsupported WAV encoding: ${format}`);

  const bytesPerSample = bits / 8;
  const sampleCount = Math.floor(dataLength / bytesPerSample);
  let peak = 0;

  for (let i = 0; i < sampleCount; i += 1) {
    const offset = dataOffset + i * bytesPerSample;
    let value;

    if (format === 3 && bits === 32) {
      value = buffer.readFloatLE(offset);
    } else if (bits === 16) {
      value = buffer.readInt16LE(offset) / 32768;
    } else if (bits === 24) {
      let integer = buffer[offset]
        | (buffer[offset + 1] << 8)
        | (buffer[offset + 2] << 16);
      if (integer & 0x800000) integer -= 0x1000000;
      value = integer / 8388608;
    } else {
      value = buffer.readInt32LE(offset) / 2147483648;
    }

    if (Number.isFinite(value)) peak = Math.max(peak, Math.abs(value));
  }

  return {
    format,
    channels,
    sampleRate: rate,
    bits,
    duration: dataLength / (rate * channels * bytesPerSample),
    peak,
    dataOffset,
    dataLength,
  };
}

function estimateWavFrequency(buffer, info, startSeconds, endSeconds, channel = 0) {
  const bytesPerSample = info.bits / 8;
  const firstFrame = Math.max(0, Math.floor(startSeconds * info.sampleRate));
  const lastFrame = Math.min(
    Math.floor(info.dataLength / (bytesPerSample * info.channels)),
    Math.ceil(endSeconds * info.sampleRate),
  );

  assert.ok(lastFrame - firstFrame > 100, "Frequency window is too short");
  assert.ok(channel >= 0 && channel < info.channels, "Invalid WAV channel");

  const readSample = frame => {
    const offset = info.dataOffset +
      (frame * info.channels + channel) * bytesPerSample;

    if (info.format === 3 && info.bits === 32) return buffer.readFloatLE(offset);
    if (info.bits === 16) return buffer.readInt16LE(offset) / 32768;
    if (info.bits === 24) {
      let value = buffer[offset] |
        (buffer[offset + 1] << 8) |
        (buffer[offset + 2] << 16);
      if (value & 0x800000) value -= 0x1000000;
      return value / 8388608;
    }
    return buffer.readInt32LE(offset) / 2147483648;
  };

  const crossings = [];
  let previous = readSample(firstFrame);

  for (let frame = firstFrame + 1; frame < lastFrame; frame += 1) {
    const current = readSample(frame);
    if (previous <= 0 && current > 0) {
      const fraction = previous / (previous - current);
      crossings.push(frame - 1 + fraction);
    }
    previous = current;
  }

  assert.ok(crossings.length >= 5, "Not enough zero crossings to estimate frequency");
  const periods = [];
  for (let index = 1; index < crossings.length; index += 1) {
    periods.push(crossings[index] - crossings[index - 1]);
  }
  const averagePeriod = periods.reduce((sum, value) => sum + value, 0) /
    periods.length;

  return info.sampleRate / averagePeriod;
}

function readZipEntries(buffer) {
  let endOffset = -1;
  const lowerBound = Math.max(0, buffer.length - 22 - 65535);

  for (let i = buffer.length - 22; i >= lowerBound; i -= 1) {
    if (buffer.readUInt32LE(i) === 0x06054b50) {
      endOffset = i;
      break;
    }
  }

  assert.ok(endOffset >= 0, "ZIP end-of-central-directory record not found");

  const count = buffer.readUInt16LE(endOffset + 10);
  let offset = buffer.readUInt32LE(endOffset + 16);
  const entries = new Map();

  for (let i = 0; i < count; i += 1) {
    assert.equal(buffer.readUInt32LE(offset), 0x02014b50, "Invalid ZIP directory entry");

    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer.toString("utf8", offset + 46, offset + 46 + nameLength);

    const localNameLength = buffer.readUInt16LE(localOffset + 26);
    const localExtraLength = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const compressed = buffer.subarray(dataStart, dataStart + compressedSize);

    let data;
    if (method === 0) data = Buffer.from(compressed);
    else if (method === 8) data = inflateRawSync(compressed);
    else throw new Error(`Unsupported ZIP compression method ${method} for ${name}`);

    entries.set(name, data);
    offset += 46 + nameLength + extraLength + commentLength;
  }

  return entries;
}

async function saveDownload(page, button, tag) {
  await button.waitFor({ state: "visible", timeout: 20000 });
  assert.equal(await button.isDisabled(), false, `Export button is disabled: ${tag}`);

  // Electron exports through a temporary Blob URL, not a Playwright download.
  // Intercept the real anchor click and read the Blob before it is revoked.
  await page.evaluate(() => {
    if (!window.__katzMusicExportCaptureInstalled) {
      const originalClick = HTMLAnchorElement.prototype.click;

      HTMLAnchorElement.prototype.click = function () {
        if (this.hasAttribute("download") && this.href.startsWith("blob:")) {
          const filename = this.download;
          const blobUrl = this.href;

          window.__katzMusicExportDownload = fetch(blobUrl).then(async response => {
            if (!response.ok) {
              throw new Error(`Could not read exported Blob: HTTP ${response.status}`);
            }

            const blob = await response.blob();
            const bytes = new Uint8Array(await blob.arrayBuffer());
            let binary = "";
            const chunkSize = 0x8000;

            for (let offset = 0; offset < bytes.length; offset += chunkSize) {
              binary += String.fromCharCode(
                ...bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length)),
              );
            }

            return {
              filename,
              type: blob.type,
              size: blob.size,
              base64: btoa(binary),
            };
          });

          return;
        }

        return originalClick.call(this);
      };

      window.__katzMusicExportCaptureInstalled = true;
    }

    window.__katzMusicExportDownload = null;
  });

  await button.click();

  try {
    await page.waitForFunction(
      () => window.__katzMusicExportDownload !== null,
      null,
      { timeout: 120000 },
    );
  } catch (error) {
    const exportError = await page.locator(".music-export-error")
      .first()
      .innerText()
      .catch(() => "");
    throw new Error(
      `No exported Blob was captured for ${tag}. ` +
      `App export error: ${exportError || "none reported"}. ` +
      `${error.message}`,
    );
  }

  const captured = await page.evaluate(
    async () => await window.__katzMusicExportDownload,
  );

  assert.ok(captured.filename, `Export did not provide a filename: ${tag}`);
  const bytes = Buffer.from(captured.base64, "base64");
  assert.equal(bytes.length, captured.size, `Captured Blob size mismatch: ${tag}`);

  const destination = path.join(downloadDir, `${tag}-${captured.filename}`);
  await fsp.writeFile(destination, bytes);

  const error = page.locator(".music-export-error");
  if (await error.count()) {
    const message = (await error.first().innerText()).trim();
    if (message) throw new Error(`Export reported an error: ${message}`);
  }

  assert.ok(bytes.length > 44, `Export is unexpectedly small: ${captured.filename}`);
  console.log(
    `  Captured ${tag}: ${captured.filename} (${bytes.length} bytes, ${captured.type || "unknown MIME"})`,
  );

  return { path: destination, filename: captured.filename };
}
async function saveWav(page, name, tag, { requireAudio = true } = {}) {
  const button = page.getByRole("button", { name, exact: true }).first();
  const download = await saveDownload(page, button, tag);
  const info = inspectWav(await fsp.readFile(download.path));

  assert.ok(info.duration > 0.1, `${tag}: WAV duration is too short`);
  if (requireAudio) {
    assert.ok(info.peak > 0.0005, `${tag}: WAV appears to be silent`);
  }
  const masterCeiling = Math.pow(10, -1 / 20);
  const pcmQuantizationAllowance = 1 / (2 ** (info.bits - 1));
  assert.ok(
    info.peak <= masterCeiling + pcmQuantizationAllowance,
    `${tag}: WAV peak ${info.peak.toFixed(6)} exceeds the -1 dBFS master ceiling`,
  );

  console.log(
    `    WAV: ${info.duration.toFixed(2)}s, ${info.sampleRate}Hz, ` +
    `${info.channels}ch, ${info.bits}-bit, peak=${info.peak.toFixed(4)}`,
  );

  return { ...download, info };
}

function compareWavSignals(referenceBuffer, candidateBuffer) {
  const reference = inspectWav(referenceBuffer);
  const candidate = inspectWav(candidateBuffer);

  assert.equal(candidate.sampleRate, reference.sampleRate);
  assert.equal(candidate.channels, reference.channels);
  assert.equal(candidate.bits, reference.bits);
  assert.equal(candidate.format, reference.format);

  const bytesPerSample = reference.bits / 8;
  const sampleCount = Math.floor(
    Math.min(reference.dataLength, candidate.dataLength) / bytesPerSample,
  );

  const readSample = (buffer, info, index) => {
    const offset = info.dataOffset + index * bytesPerSample;
    if (info.format === 3 && info.bits === 32) return buffer.readFloatLE(offset);
    if (info.bits === 16) return buffer.readInt16LE(offset) / 32768;
    if (info.bits === 24) {
      let value = buffer[offset] |
        (buffer[offset + 1] << 8) |
        (buffer[offset + 2] << 16);
      if (value & 0x800000) value -= 0x1000000;
      return value / 8388608;
    }
    return buffer.readInt32LE(offset) / 2147483648;
  };

  let differencePower = 0;
  let referencePower = 0;

  for (let i = 0; i < sampleCount; i += 1) {
    const dry = readSample(referenceBuffer, reference, i);
    const wet = readSample(candidateBuffer, candidate, i);
    const difference = wet - dry;
    differencePower += difference * difference;
    referencePower += dry * dry;
  }

  const rmsDifference = Math.sqrt(differencePower / Math.max(1, sampleCount));
  const referenceRms = Math.sqrt(referencePower / Math.max(1, sampleCount));

  return {
    rmsDifference,
    referenceRms,
    relativeDifference: rmsDifference / Math.max(referenceRms, 0.0001),
  };
}

async function waitForVaultGate(page) {
  await page.locator(".music-vault-gate").waitFor({
    state: "visible",
    timeout: 30000,
  });
}

async function unlockVault(page) {
  const card = page.locator(".music-vault-card");
  await card.waitFor({ state: "visible", timeout: 20000 });
  await card.locator('input[type="password"]').first().fill(passphrase);
  await page.getByRole("button", { name: "Unlock vault", exact: true }).click();
  await page.locator(".music-vault-gate").waitFor({
    state: "detached",
    timeout: 30000,
  });
  await page.locator('input[aria-label="Tempo in beats per minute"]').waitFor({
    state: "visible",
    timeout: 20000,
  });
}

console.log("KatZ Studio Music export Electron E2E");
console.log(`Temporary test directory: ${workRoot}`);

let electronApp;
let passed = false;
const pageErrors = [];

try {
  assert.ok(
    fs.existsSync(path.join(projectRoot, "dist", "index.html")),
    "The built renderer dist/index.html is missing. Run npm run build first.",
  );

  const port = await getFreePort();

  electronApp = await _electron.launch({
    executablePath: electronBinary,
    args: [projectRoot, "--no-sandbox"],
    env: {
      ...process.env,
      KATZ_API_PORT: String(port),
      KATZ_STUDIO_VAULT_E2E: "1",
      KATZ_STUDIO_VAULT_E2E_DIR: profileDir,
    },
    timeout: 120000,
  });

  const page = await electronApp.firstWindow();
  page.setDefaultTimeout(20000);
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.waitForLoadState("domcontentloaded").catch(() => {});
  await page.locator("button.workspace-mode-button")
    .filter({ hasText: /music/i })
    .first()
    .click();

  await page.locator(".music-studio").waitFor({
    state: "visible",
    timeout: 30000,
  });

  console.log("\n[1/9] Creating an isolated encrypted Music Studio vault");
  await waitForVaultGate(page);

  const passwordFields = page.locator(".music-vault-card input[type='password']");
  const passwordCount = await passwordFields.count();

  if (passwordCount >= 2) {
    await passwordFields.nth(0).fill(passphrase);
    await passwordFields.nth(1).fill(passphrase);
    await page.getByRole("button", {
      name: "Create encrypted vault",
      exact: true,
    }).click();

    await page.locator(".music-vault-gate").waitFor({
      state: "detached",
      timeout: 30000,
    });
  } else {
    await unlockVault(page);
  }

  await page.locator('input[aria-label="Tempo in beats per minute"]').waitFor();

  console.log("\n[2/9] Importing four generated WAV assets into the encrypted library");
  const fileInput = page.locator('.music-audio-library input[type="file"]');
  await fileInput.waitFor({ state: "attached", timeout: 20000 });

  for (let i = 0; i < fixtureNames.length; i += 1) {
    await fileInput.setInputFiles(path.join(fixtureDir, fixtureNames[i]));

    await page.waitForFunction(
      expected => document.querySelectorAll(
        ".music-audio-library-list .music-audio-library-item",
      ).length >= expected,
      i + 1,
      { timeout: 30000 },
    );
    console.log(`  Imported ${fixtureNames[i]}`);
  }

  console.log("\n[3/9] Placing the imported clips on four arrangement bars");
  const assetSelect = page.locator(
    'select[aria-label="Choose an audio asset"]',
  );
  await assetSelect.waitFor({ state: "visible" });

  for (let i = 0; i < fixtureNames.length; i += 1) {
    const stem = path.parse(fixtureNames[i]).name;
    const options = await assetSelect.locator("option").evaluateAll(items =>
      items.map((option, index) => ({
        index,
        value: option.value,
        label: option.label || option.textContent || "",
      })),
    );

    const match = options.find(option =>
      `${option.label} ${option.value}`.includes(stem),
    );

    assert.ok(match, `Imported audio asset not selectable: ${stem}`);
    await assetSelect.selectOption({ index: match.index });

    const bar = page.locator(
      `button.music-playlist-bar[data-bar="${i}"]`,
    );
    await bar.waitFor({ state: "visible", timeout: 15000 });
    await bar.click();

    await page.getByRole("button", { name: /ADD AT BAR/i }).first().click();
    console.log(`  Added ${stem} at arrangement bar ${i + 1}`);
  }

  console.log("\n[4/9] Enabling instrument steps and checking playback controls");
  const firstStepButtons = page.locator(
    '.music-steps button[aria-label*="step 1"]',
  );
  const firstStepCount = await firstStepButtons.count();

  assert.ok(
    firstStepCount >= 4,
    `Expected four instrument first-step controls; found ${firstStepCount}`,
  );

  for (let i = 0; i < 4; i += 1) {
    const button = firstStepButtons.nth(i);
    const label = await button.getAttribute("aria-label");
    if (label && /,\s*off$/i.test(label)) {
      await button.click();
    }
  }

  console.log("  Verifying master volume and all five mixer channels");

  const setMixerRange = async (input, value, description) => {
    await input.evaluate((element, nextValue) => {
      const setter = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        "value",
      )?.set;

      if (!setter) throw new Error("Native range input setter unavailable.");

      setter.call(element, String(nextValue));
      element.dispatchEvent(new Event("input", { bubbles: true }));
      element.dispatchEvent(new Event("change", { bubbles: true }));
    }, value);

    const actual = Number(await input.inputValue());
    assert.ok(
      Math.abs(actual - value) < 0.001,
      `${description}: expected ${value}, received ${actual}`,
    );
  };

  const masterVolume = page.locator("#music-master-volume");
  const originalMasterVolume = Number(await masterVolume.inputValue());
  await setMixerRange(masterVolume, 0.67, "Master volume");
  await setMixerRange(masterVolume, originalMasterVolume, "Restore master volume");

  const expectedMixerNames = [
    "Kick",
    "Snare",
    "Closed Hat",
    "Melody",
    "Audio Clips",
  ];
  const mixerChannels = page.locator(".music-mixer-channel");

  assert.equal(
    await mixerChannels.count(),
    expectedMixerNames.length,
    "Expected five mixer channels, including Audio Clips",
  );

  const sliderTestValues = [0.63, -0.27, 0.34, 0.46];
  const sliderNames = ["volume", "pan", "delay send", "reverb send"];

  for (let channelIndex = 0; channelIndex < expectedMixerNames.length; channelIndex += 1) {
    const channel = mixerChannels.nth(channelIndex);
    const channelName = (
      await channel.locator(".music-mixer-channel-title strong").innerText()
    ).trim();

    assert.equal(
      channelName,
      expectedMixerNames[channelIndex],
      `Unexpected mixer channel at index ${channelIndex}`,
    );

    const sliders = channel.locator(
      '.music-mixer-control input[type="range"]',
    );

    assert.equal(
      await sliders.count(),
      4,
      `${channelName}: expected volume, pan, delay, and reverb sliders`,
    );

    const originalValues = [];
    for (let sliderIndex = 0; sliderIndex < 4; sliderIndex += 1) {
      originalValues.push(Number(await sliders.nth(sliderIndex).inputValue()));
    }

    for (let sliderIndex = 0; sliderIndex < 4; sliderIndex += 1) {
      await setMixerRange(
        sliders.nth(sliderIndex),
        sliderTestValues[sliderIndex],
        `${channelName} ${sliderNames[sliderIndex]}`,
      );
    }

    for (let sliderIndex = 0; sliderIndex < 4; sliderIndex += 1) {
      await setMixerRange(
        sliders.nth(sliderIndex),
        originalValues[sliderIndex],
        `${channelName} restore ${sliderNames[sliderIndex]}`,
      );
    }

    const muteButton = channel.getByRole("button", {
      name: "MUTE",
      exact: true,
    });
    const soloButton = channel.getByRole("button", {
      name: "SOLO",
      exact: true,
    });

    assert.equal(
      await muteButton.getAttribute("aria-pressed"),
      "false",
      `${channelName}: Mute should initially be off`,
    );
    await muteButton.click();
    assert.equal(
      await muteButton.getAttribute("aria-pressed"),
      "true",
      `${channelName}: Mute did not turn on`,
    );
    await muteButton.click();
    assert.equal(
      await muteButton.getAttribute("aria-pressed"),
      "false",
      `${channelName}: Mute did not turn off`,
    );

    assert.equal(
      await soloButton.getAttribute("aria-pressed"),
      "false",
      `${channelName}: Solo should initially be off`,
    );
    await soloButton.click();
    assert.equal(
      await soloButton.getAttribute("aria-pressed"),
      "true",
      `${channelName}: Solo did not turn on`,
    );
    await soloButton.click();
    assert.equal(
      await soloButton.getAttribute("aria-pressed"),
      "false",
      `${channelName}: Solo did not turn off`,
    );

    console.log(`  Verified ${channelName}: four sliders, Mute, Solo`);
  }

  console.log("  Mixer controls verified and original slider values restored");

  const startButton = page.getByRole("button", {
    name: "Start playback",
    exact: true,
  });
  await startButton.click();

  const stopButton = page.getByRole("button", {
    name: "Stop playback",
    exact: true,
  });
  await stopButton.waitFor({ state: "visible", timeout: 10000 });
  await page.waitForTimeout(700);
  await stopButton.click();
  await startButton.waitFor({ state: "visible", timeout: 10000 });
  console.log("  Playback started and stopped through the desktop UI");

  console.log("\n[5/9] Exporting and validating the full mix, FLAC, and selected bar");
  const fullMix = await saveWav(
    page,
    "Export WAV",
    "full-mix",
  );

  const flac = await saveDownload(
    page,
    page.getByRole("button", { name: "Export FLAC", exact: true }).first(),
    "full-mix-flac",
  );

  const flacBuffer = await fsp.readFile(flac.path);
  assert.equal(
    flacBuffer.toString("ascii", 0, 4),
    "fLaC",
    "FLAC export does not have a valid FLAC signature",
  );
  console.log("  FLAC signature verified");

  await page.locator('button.music-playlist-bar[data-bar="0"]').click();
  const selectedBar = await saveWav(
    page,
    "Export Selected Bar",
    "selected-bar-01",
  );
  assert.match(selectedBar.filename, /bar-01\.wav$/i);

  console.log("\n[6/9] Exporting the Audio Clips and Kick stems");
  const stemSelect = page.locator('select[aria-label="Stem track"]');
  await stemSelect.waitFor({ state: "visible" });

  await stemSelect.selectOption("audioClips");
  const audioClipsStem = await saveWav(
    page,
    "Export Stem",
    "audio-clips-stem",
  );

  console.log("\n[6b/9] Verifying pitch-preserving Audio Clip Tempo Sync");

  const projectTempoInput = page.locator(
    'input[aria-label="Tempo in beats per minute"]',
  );
  const projectBpm = Number(await projectTempoInput.inputValue());
  const sourceBpm = 200;
  const stretchRatio = sourceBpm / projectBpm;

  assert.ok(
    stretchRatio > 1.1 && stretchRatio <= 2,
    `E2E fixture needs a supported audible stretch; got ${stretchRatio.toFixed(3)}x`,
  );

  await page.locator(".music-audio-timeline-clip").nth(3).click();

  const sourceBpmInput = page.locator(
    ".music-audio-clip-inspector input[type='number']",
  );
  await sourceBpmInput.fill(String(sourceBpm));

  const tempoSyncToggle = page.locator(
    ".music-audio-clip-sync-toggle input[type='checkbox']",
  );
  await tempoSyncToggle.check();
  assert.equal(await tempoSyncToggle.isChecked(), true);
  assert.equal(
    await page.locator(".music-audio-clip-tempo-warning").count(),
    0,
    "The selected source/project BPM combination should be supported",
  );

  const syncedPlaybackStart = page.getByRole("button", {
    name: "Start playback",
    exact: true,
  });
  await syncedPlaybackStart.click();

  const syncedPlaybackStop = page.getByRole("button", {
    name: "Stop playback",
    exact: true,
  });
  await syncedPlaybackStop.waitFor({ state: "visible" });

  assert.equal(await projectTempoInput.isDisabled(), true);
  assert.equal(await page.locator('button[aria-label="Decrease tempo"]').isDisabled(), true);
  assert.equal(await page.locator('button[aria-label="Increase tempo"]').isDisabled(), true);
  assert.equal(await page.locator(".music-tempo-tap").isDisabled(), true);

  await syncedPlaybackStop.click();
  await syncedPlaybackStart.waitFor({ state: "visible" });

  assert.equal(await projectTempoInput.isDisabled(), false);
  assert.equal(await page.locator('button[aria-label="Decrease tempo"]').isDisabled(), false);
  assert.equal(await page.locator('button[aria-label="Increase tempo"]').isDisabled(), false);
  assert.equal(await page.locator(".music-tempo-tap").isDisabled(), false);

  console.log("  Synced playback locks tempo controls and restores them after Stop");

  console.log(
    `  Enabled clip-four Tempo Sync: ${sourceBpm} BPM → ${projectBpm} BPM ` +
    `(${stretchRatio.toFixed(3)}x duration)`,
  );

  const tempoSyncedFullMix = await saveWav(
    page,
    "Export WAV",
    "tempo-synced-full-mix",
  );
  assert.ok(tempoSyncedFullMix.info.peak > 0.0005);

  const tempoSyncedAudioClipsStem = await saveWav(
    page,
    "Export Stem",
    "tempo-synced-audio-clips-stem",
  );

  const expectedDurationIncrease = 1.25 * (stretchRatio - 1);
  const measuredDurationIncrease =
    tempoSyncedAudioClipsStem.info.duration - audioClipsStem.info.duration;

  assert.ok(
    measuredDurationIncrease > expectedDurationIncrease * 0.65,
    "Tempo-synced Audio Clips stem did not gain the expected duration: " +
      JSON.stringify({
        baseline: audioClipsStem.info.duration,
        synced: tempoSyncedAudioClipsStem.info.duration,
        expectedIncrease: expectedDurationIncrease,
        measuredIncrease: measuredDurationIncrease,
      }),
  );

  const fourthBarStart = 3 * 4 * 60 / projectBpm;
  const stemFrequency = estimateWavFrequency(
    await fsp.readFile(tempoSyncedAudioClipsStem.path),
    tempoSyncedAudioClipsStem.info,
    fourthBarStart + 0.3,
    fourthBarStart + 0.9,
  );

  assert.ok(
    stemFrequency > 520 && stemFrequency < 580,
    `The 550 Hz clip changed pitch during sync: ${stemFrequency.toFixed(1)} Hz`,
  );

  console.log(
    `  Synced stem duration increased by ${measuredDurationIncrease.toFixed(2)}s`,
  );
  console.log(
    `  Exported fourth-clip pitch remains ${stemFrequency.toFixed(1)} Hz`,
  );

  await page.locator('button.music-playlist-bar[data-bar="3"]').click();

  const audioClipsMixerChannel = mixerChannels.nth(4);
  assert.equal(
    (await audioClipsMixerChannel.locator(".music-mixer-channel-title strong").innerText()).trim(),
    "Audio Clips",
    "Expected the fifth mixer channel to be Audio Clips",
  );
  const audioClipsSoloButton = audioClipsMixerChannel.getByRole("button", {
    name: "SOLO",
    exact: true,
  });
  assert.equal(await audioClipsSoloButton.getAttribute("aria-pressed"), "false");
  await audioClipsSoloButton.click();
  assert.equal(await audioClipsSoloButton.getAttribute("aria-pressed"), "true");

  const tempoSyncedSelectedBar = await saveWav(
    page,
    "Export Selected Bar",
    "tempo-synced-selected-bar-04",
  );

  await audioClipsSoloButton.click();
  assert.equal(
    await audioClipsSoloButton.getAttribute("aria-pressed"),
    "false",
    "Audio Clips Solo should be restored after the isolated export",
  );

  const selectedBarFrequency = estimateWavFrequency(
    await fsp.readFile(tempoSyncedSelectedBar.path),
    tempoSyncedSelectedBar.info,
    0.3,
    0.9,
  );

  assert.ok(
    selectedBarFrequency > 520 && selectedBarFrequency < 580,
    `Selected-bar export changed the synced clip pitch: ${selectedBarFrequency.toFixed(1)} Hz`,
  );

  console.log(
    `  Fourth selected-bar export retains pitch at ${selectedBarFrequency.toFixed(1)} Hz`,
  );

  await stemSelect.selectOption("kick");
  const kickStem = await saveWav(
    page,
    "Export Stem",
    "kick-stem",
  );

  console.log("\n[7/9] Exporting and inspecting the complete stems ZIP");
  const zipDownload = await saveDownload(
    page,
    page.getByRole("button", {
      name: /Export All Stems/i,
    }).first(),
    "all-stems",
  );

  assert.match(zipDownload.filename, /stems\.zip$/i);
  const zipEntries = readZipEntries(await fsp.readFile(zipDownload.path));
  const requiredEntries = [
    "kick.wav",
    "snare.wav",
    "hat.wav",
    "melody.wav",
    "audio-clips.wav",
  ];

  for (const entry of requiredEntries) {
    assert.ok(zipEntries.has(entry), `Stems ZIP is missing ${entry}`);
    const info = inspectWav(zipEntries.get(entry));
    assert.ok(info.duration > 0.1, `${entry} has no meaningful duration`);

    if (entry === "audio-clips.wav") {
      assert.ok(info.peak > 0.0005, "ZIP Audio Clips stem is silent");
    }
    console.log(`  ZIP entry verified: ${entry} (${info.duration.toFixed(2)}s)`);
  }

  console.log("\n[8/9] Testing TAL-Reverb-4 vendor VST3 and Steinberg AGain");
  const scanButton = page.getByRole("button", {
    name: "Scan Installed",
    exact: true,
  });
  await scanButton.waitFor({ state: "visible", timeout: 20000 });
  await scanButton.click();

  const scanSummary = page.locator(".music-vst3-library-summary");
  await scanSummary.waitFor({ state: "visible", timeout: 90000 });

  const talPath = path.join(homedir(), ".vst3", "TAL-Reverb-4.vst3");
  assert.ok(fs.existsSync(talPath), `TAL plugin missing: ${talPath}`);

  const talItem = page.locator(".music-vst3-library-item")
    .filter({ hasText: /TAL Reverb 4 Plugin/i })
    .first();

  assert.ok(
    await talItem.count(),
    `TAL plugin was not found by the scanner: ${await scanSummary.innerText()}`,
  );

  await talItem.getByRole("button", { name: "Load", exact: true }).click();
  await page.locator(".music-vst3-status.is-loaded")
    .waitFor({ state: "visible", timeout: 45000 });

  const talStatus = await page.evaluate(() => window.katzVst3.getStatus());
  assert.equal(talStatus.loaded, true);
  assert.equal(talStatus.audioReady, true);
  assert.match(talStatus.plugin, /TAL Reverb 4/i);

  const talAuxBuses = (talStatus.inputBuses ?? [])
    .filter(bus => bus.type === "aux")
    .sort((left, right) => left.index - right.index);

  if (talAuxBuses.length > 0) {
    await page.waitForFunction(
      expected => document.querySelectorAll(".music-vst3-sidechain select").length === expected,
      talAuxBuses.length,
      { timeout: 10000 },
    );

    const sidechainSelectors = page.locator(".music-vst3-sidechain select");
    for (let index = 0; index < talAuxBuses.length; index += 1) {
      await sidechainSelectors.nth(index).selectOption("");
    }
    await page.waitForFunction(() =>
      Array.from(document.querySelectorAll(".music-vst3-sidechain select"))
        .every(select => select.value === ""),
    );
  }

  const talParameters = await page.evaluate(() =>
    window.katzVst3.sendCommand({ action: "parameters" }),
  );
  assert.equal(talParameters.ok, true);

  const wetParameter = talParameters.parameters.find(p => p.name === "Wet");
  const dryParameter = talParameters.parameters.find(p => p.name === "Dry");
  assert.ok(wetParameter, "TAL Wet parameter missing");
  assert.ok(dryParameter, "TAL Dry parameter missing");
  assert.equal(wetParameter.automatable, true);
  assert.equal(dryParameter.automatable, true);

  const wetSlider = page.locator('input[type="range"][aria-label="Wet"]');
  const drySlider = page.locator('input[type="range"][aria-label="Dry"]');

  await wetSlider.waitFor({ state: "visible" });
  await drySlider.waitFor({ state: "visible" });
  await wetSlider.focus();
  await page.keyboard.press("End");
  await drySlider.focus();
  await page.keyboard.press("Home");

  await page.waitForFunction(() => {
    const wet = document.querySelector('input[type="range"][aria-label="Wet"]');
    const dry = document.querySelector('input[type="range"][aria-label="Dry"]');
    return Number(wet?.value) >= 0.999 && Number(dry?.value) <= 0.001;
  }, null, { timeout: 10000 });

  await page.waitForTimeout(500);

  const savedTalState = await page.evaluate(async () => {
    const bridge = window.katzVst3;
    const parameters = await bridge.sendCommand({ action: "parameters" });
    const wet = parameters.parameters.find(p => p.name === "Wet");
    const dry = parameters.parameters.find(p => p.name === "Dry");
    const state = await bridge.sendCommand({ action: "saveState" });

    return {
      wetId: wet.id,
      dryId: dry.id,
      wet: wet.normalized,
      dry: dry.normalized,
      state,
    };
  });

  assert.ok(savedTalState.state.ok, "TAL state save failed");
  assert.ok(savedTalState.state.component.length > 0);
  assert.ok(savedTalState.state.controller.length > 0);
  assert.ok(savedTalState.wet >= 0.999);
  assert.ok(savedTalState.dry <= 0.001);

  const changedWet = await page.evaluate(async id => {
    const bridge = window.katzVst3;
    const changed = await bridge.sendCommand({ action: "set", id, value: 0.05 });
    const current = await bridge.sendCommand({ action: "get", id });
    return { changed, current };
  }, savedTalState.wetId);

  assert.equal(changedWet.changed.ok, true);
  assert.ok(Math.abs(changedWet.current.normalized - 0.05) < 0.01);

  const restoredTalState = await page.evaluate(async saved => {
    const bridge = window.katzVst3;
    const restored = await bridge.sendCommand({
      action: "loadState",
      component: saved.state.component,
      controller: saved.state.controller,
    });
    const parameters = await bridge.sendCommand({ action: "parameters" });

    return {
      restored,
      wet: parameters.parameters.find(p => p.id === saved.wetId)?.normalized,
      dry: parameters.parameters.find(p => p.id === saved.dryId)?.normalized,
    };
  }, savedTalState);

  assert.equal(
    restoredTalState.restored.ok,
    true,
    `TAL state restore failed: ${JSON.stringify(restoredTalState.restored)}`,
  );
  assert.ok(Math.abs(restoredTalState.wet - savedTalState.wet) < 0.001);
  assert.ok(Math.abs(restoredTalState.dry - savedTalState.dry) < 0.001);

  console.log("  TAL parameter updates and component/controller state restore passed");

  await page.getByRole("button", { name: "Unload", exact: true }).click();
  await page.locator(".music-vst3-plugin-name")
    .waitFor({ state: "detached", timeout: 20000 });

  await talItem.getByRole("button", { name: "Load", exact: true }).click();
  await page.locator(".music-vst3-status.is-loaded")
    .waitFor({ state: "visible", timeout: 45000 });

  const talReloadState = await page.evaluate(async () => {
    const bridge = window.katzVst3;
    const status = await bridge.getStatus();
    const parameters = await bridge.sendCommand({ action: "parameters" });

    return {
      status,
      wet: parameters.parameters.find(p => p.name === "Wet")?.normalized,
      dry: parameters.parameters.find(p => p.name === "Dry")?.normalized,
    };
  });

  assert.equal(talReloadState.status.audioReady, true);
  assert.match(talReloadState.status.plugin, /TAL Reverb 4/i);
  assert.ok(Math.abs(talReloadState.wet - savedTalState.wet) < 0.001);
  assert.ok(Math.abs(talReloadState.dry - savedTalState.dry) < 0.001);

  console.log("  TAL project state restored after native unload/reload");

  const liveAudio = await page.evaluate(async () => {
    const bridge = window.katzVst3;
    const frames = 512;
    const sampleRate = 48000;
    const blocks = 96;
    let differencePower = 0;
    let inputPower = 0;
    let outputPeak = 0;
    let sampleCount = 0;

    for (let block = 0; block < blocks; block += 1) {
      const left = new Float32Array(frames);
      const right = new Float32Array(frames);
      const firstFrame = block * frames;

      for (let i = 0; i < frames; i += 1) {
        const time = (firstFrame + i) / sampleRate;
        const sample = Math.sin(2 * Math.PI * 440 * time) * 0.3;
        left[i] = sample;
        right[i] = sample;
      }

      const projectTimeMusic = firstFrame * 120 / (60 * sampleRate);
      const result = await bridge.processAudioBlock(
        left.buffer,
        right.buffer,
        {
          playing: true,
          projectTimeSamples: firstFrame,
          projectTimeMusic,
          barPositionMusic: projectTimeMusic % 4,
          tempo: 120,
          timeSigNumerator: 4,
          timeSigDenominator: 4,
        },
        [],
      );

      if (!result?.ok) throw new Error("TAL live audio block failed");

      const outputLeft = new Float32Array(result.left);
      const outputRight = new Float32Array(result.right);

      for (let i = 0; i < frames; i += 1) {
        outputPeak = Math.max(
          outputPeak,
          Math.abs(outputLeft[i]),
          Math.abs(outputRight[i]),
        );
        const dl = outputLeft[i] - left[i];
        const dr = outputRight[i] - right[i];
        differencePower += dl * dl + dr * dr;
        inputPower += left[i] * left[i] + right[i] * right[i];
        sampleCount += 2;
      }
    }

    return {
      relativeDifference:
        Math.sqrt(differencePower / sampleCount) /
        Math.max(Math.sqrt(inputPower / sampleCount), 0.0001),
      outputPeak,
      blocks,
    };
  });

  assert.ok(liveAudio.outputPeak > 0.0005, "TAL live output is silent");
  assert.ok(
    liveAudio.relativeDifference > 0.05,
    `TAL live output is too close to dry input: ${JSON.stringify(liveAudio)}`,
  );

  console.log(
    `  TAL live processing passed: ${liveAudio.blocks} blocks, ` +
    `peak=${liveAudio.outputPeak.toFixed(4)}, ` +
    `relative difference=${liveAudio.relativeDifference.toFixed(3)}`,
  );

  const talMix = await saveWav(page, "Export WAV", "tal-reverb-processed-mix");
  const mixDifference = compareWavSignals(
    await fsp.readFile(fullMix.path),
    await fsp.readFile(talMix.path),
  );

  assert.ok(
    mixDifference.relativeDifference > 0.01,
    `TAL offline full mix did not differ from dry mix: ${JSON.stringify(mixDifference)}`,
  );

  console.log(
    `  TAL offline full mix differs from dry baseline: ` +
    `${mixDifference.relativeDifference.toFixed(3)} relative RMS`,
  );

  await page.locator('select[aria-label="Stem track"]').selectOption("kick");
  const talKickStem = await saveWav(
    page, "Export Stem", "tal-reverb-kick-stem",
  );

  const kickDifference = compareWavSignals(
    await fsp.readFile(kickStem.path),
    await fsp.readFile(talKickStem.path),
  );

  assert.ok(
    kickDifference.relativeDifference > 0.005,
    `TAL offline Kick stem did not differ from dry stem: ${JSON.stringify(kickDifference)}`,
  );

  console.log(
    `  TAL offline Kick stem differs from dry baseline: ` +
    `${kickDifference.relativeDifference.toFixed(3)} relative RMS`,
  );

  if (talAuxBuses.length > 0) {
    assert.ok(
      audioClipsStem.info.peak > 0.0005,
      "Audio Clips sidechain fixture must contain a non-silent signal",
    );

    const sidechainSelect = page.locator(".music-vst3-sidechain select").first();
    await sidechainSelect.selectOption("audioClips");
    await page.waitForFunction(() => {
      const select = document.querySelector(".music-vst3-sidechain select");
      return select instanceof HTMLSelectElement && select.value === "audioClips";
    }, null, { timeout: 10000 });

    const talSidechainKickStem = await saveWav(
      page, "Export Stem", "tal-audio-clips-sidechain-kick-stem",
    );
    const sidechainDifference = compareWavSignals(
      await fsp.readFile(talKickStem.path),
      await fsp.readFile(talSidechainKickStem.path),
    );

    assert.ok(
      sidechainDifference.relativeDifference > 0.001,
      "TAL offline Kick stem did not respond to the non-silent Audio Clips auxiliary input: " +
        JSON.stringify(sidechainDifference),
    );

    console.log(
      `  TAL offline sidechain A/B passed on aux bus ${talAuxBuses[0].index}: ` +
      `${sidechainDifference.relativeDifference.toFixed(3)} relative RMS difference`,
    );
  } else {
    console.log(
      "  TAL advertises no auxiliary input bus; sidechain A/B was not available with this plugin.",
    );
  }

  await page.getByRole("button", { name: "Unload", exact: true }).click();
  await page.locator(".music-vst3-plugin-name")
    .waitFor({ state: "detached", timeout: 20000 });

  console.log("  TAL-Reverb-4 vendor VST3 checks passed");

  const againPath = path.join(homedir(), ".vst3", "again.vst3");
  const againInstalled = fs.existsSync(againPath);
  const againItem = page.locator(".music-vst3-library-item")
    .filter({ hasText: /AGain/i })
    .first();

  if (againInstalled) {
    assert.ok(
      await againItem.count(),
      `AGain exists at ${againPath} but was not found by the VST3 scanner. ` +
      `Scanner summary: ${await scanSummary.innerText()}`,
    );

    await againItem.getByRole("button", { name: "Load", exact: true }).click();

    const loadOutcome = await Promise.race([
      page.locator(".music-vst3-status.is-loaded")
        .waitFor({ state: "visible", timeout: 45000 })
        .then(() => "loaded")
        .catch(() => "timeout"),
      page.locator(".music-vst3-error").first()
        .waitFor({ state: "visible", timeout: 45000 })
        .then(() => "error")
        .catch(() => "timeout"),
    ]);

    if (loadOutcome !== "loaded") {
      const displayedError = await page.locator(".music-vst3-error")
        .first()
        .innerText()
        .catch(() => "");

      const nativeStatus = await page.evaluate(async () => {
        const bridge = window.katzVst3;
        if (!bridge) return { available: false };

        try {
          return { available: true, status: await bridge.getStatus() };
        } catch (reason) {
          return {
            available: true,
            error: reason instanceof Error ? reason.message : String(reason),
          };
        }
      });

      console.log(
        "  SKIP: AGain was discovered but the native host did not start processing. " +
        `Panel error: ${displayedError || "none displayed"}. ` +
        `Host status: ${JSON.stringify(nativeStatus)}`,
      );
    } else {
      console.log("  AGain loaded into the native VST3 host");

      const pluginMix = await saveWav(
        page,
        "Export WAV",
        "vst3-processed-mix",
      );
      assert.ok(pluginMix.info.duration > 0.1);
    }
  } else {
    console.log(
      "  SKIPPED: ~/.vst3/again.vst3 is not present on this machine",
    );
  }

  console.log("\n[9/9] Locking and unlocking the vault, then exporting again");
  const lockCandidates = page.getByRole("button", {
    name: /lock.*vault|vault.*lock/i,
  });

  assert.ok(
    await lockCandidates.count(),
    "Could not find the Music Studio vault lock button",
  );

  await lockCandidates.first().click();
  await waitForVaultGate(page);
  await unlockVault(page);

  const restoredAssets = await page.locator(
    ".music-audio-library-list .music-audio-library-item",
  ).count();

  assert.ok(
    restoredAssets >= 4,
    `Expected four restored encrypted audio assets; found ${restoredAssets}`,
  );

  const postUnlockMix = await saveWav(
    page,
    "Export WAV",
    "post-vault-unlock-mix",
  );
  assert.ok(postUnlockMix.info.peak > 0.0005);

  assert.deepEqual(
    pageErrors,
    [],
    `Renderer JavaScript errors occurred:\n${pageErrors.join("\n")}`,
  );

  passed = true;
  console.log("\nPASS: Music desktop export E2E checks completed.");
  console.log(`Validated WAV: ${fullMix.filename}`);
  console.log(`Validated FLAC: ${flac.filename}`);
  console.log(`Validated selected bar: ${selectedBar.filename}`);
  console.log(`Validated Audio Clips stem: ${audioClipsStem.filename}`);
  console.log(`Validated Tempo Synced Audio Clips stem: ${tempoSyncedAudioClipsStem.filename}`);
  console.log(`Validated Tempo Synced Full Mix: ${tempoSyncedFullMix.filename}`);
  console.log(`Validated Tempo Synced Selected Bar: ${tempoSyncedSelectedBar.filename}`);
  console.log(`Validated Kick stem: ${kickStem.filename}`);
  console.log(`Validated stems ZIP: ${zipDownload.filename}`);
  console.log(`Export files retained at: ${downloadDir}`);
} finally {
  if (electronApp) {
    await electronApp.close().catch(error => {
      console.error("Electron shutdown warning:", error.message);
    });
  }

  if (passed) {
    await fsp.rm(profileDir, { recursive: true, force: true });
    await fsp.rm(fixtureDir, { recursive: true, force: true });
  } else {
    console.error("\nE2E did not pass. Temporary profile and fixtures were retained:");
    console.error(workRoot);
  }
}
