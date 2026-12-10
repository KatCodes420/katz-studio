#!/usr/bin/env node
"use strict";

const fs = require("node:fs");
const assert = require("node:assert/strict");
const ts = require("typescript");

const {
  isAvailableWavAsset,
  canAssignDrumSampleAsset,
  canOpenSampleSlicerAsset
} = require("../src/music/sampleLibrary.ts");

const browser = fs.readFileSync("src/components/AssetBrowser.tsx", "utf8");
const music = fs.readFileSync("src/components/MusicStudio.tsx", "utf8");

for (const [file, source] of [
  ["AssetBrowser.tsx", browser],
  ["MusicStudio.tsx", music]
]) {
  const ast = ts.createSourceFile(
    file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX
  );
  assert.equal(ast.parseDiagnostics.length, 0, `${file} has parser errors.`);
}

let passed = 0;
function test(name, callback) {
  callback();
  passed++;
  console.log(`PASS ${passed}: ${name}`);
}

const wav = (overrides = {}) => ({
  kind: "audio",
  name: "breakbeat.wav",
  mime: "audio/wav",
  size: 256 * 1024,
  duration: 12,
  available: true,
  ...overrides
});

test("Shared library recognizes WAV files by extension or MIME", () => {
  assert.equal(isAvailableWavAsset(wav()), true);
  assert.equal(isAvailableWavAsset(wav({
    name: "loop.bin", mime: "audio/x-wav"
  })), true);
  assert.equal(isAvailableWavAsset(wav({
    name: "loop.mp3", mime: "audio/mpeg"
  })), false);
});

test("Direct drum assignment retains the 512 KB limit", () => {
  assert.equal(canAssignDrumSampleAsset(wav()), true);
  assert.equal(canAssignDrumSampleAsset(wav({
    size: 512 * 1024
  })), true);
  assert.equal(canAssignDrumSampleAsset(wav({
    size: 512 * 1024 + 1
  })), false);
});

test("WAV slicer accepts sources up to 8 MB", () => {
  assert.equal(canOpenSampleSlicerAsset(wav({
    size: 8 * 1024 * 1024
  })), true);
  assert.equal(canOpenSampleSlicerAsset(wav({
    size: 8 * 1024 * 1024 + 1
  })), false);
});

test("WAV slicer enforces the 60-second duration limit", () => {
  assert.equal(canOpenSampleSlicerAsset(wav({ duration: 60 })), true);
  assert.equal(canOpenSampleSlicerAsset(wav({ duration: 60.01 })), false);
  assert.equal(canOpenSampleSlicerAsset(wav({ duration: 0 })), true);
});

test("Unavailable, empty and non-audio assets are rejected", () => {
  assert.equal(canOpenSampleSlicerAsset(wav({ available: false })), false);
  assert.equal(canAssignDrumSampleAsset(wav({ available: false })), false);
  assert.equal(canOpenSampleSlicerAsset(wav({ size: 0 })), false);
  assert.equal(canOpenSampleSlicerAsset(wav({ kind: "video" })), false);
});

test("Asset Browser exposes separate drum and slicer destinations", () => {
  assert.ok(browser.includes("canAssignDrumSampleAsset"));
  assert.ok(browser.includes("canOpenSampleSlicerAsset"));
  assert.ok(browser.includes('dispatchSelectedAsset("drum")'));
  assert.ok(browser.includes('dispatchSelectedAsset("slicer")'));
  assert.ok(browser.includes("Open in WAV Slicer"));
  assert.ok(browser.includes('musicAction }'));
});

test("Music Studio routes slicer requests through the shared asset fetch", () => {
  assert.ok(music.includes('request.musicAction === "slicer"'));
  assert.ok(music.includes("loadSampleSliceFile(file)"));
  assert.ok(music.includes("fetchStudioAssetFile(request.asset)"));
  assert.ok(music.includes("setSampleSliceSourceName(file.name)"));
});

test("Slicer retains WAV, size, duration and frame validation", () => {
  assert.ok(music.includes("file.size > 8 * 1024 * 1024"));
  assert.ok(music.includes("decoded.duration > 60"));
  assert.ok(music.includes("decoded.length < 16"));
  assert.ok(music.includes("Choose a WAV between 16 samples and 60 seconds long."));
});

test("Direct drum loading remains independent and capped at 512 KB", () => {
  assert.ok(music.includes("file.size > 512 * 1024"));
  assert.ok(music.includes("importDrumSampleRef.current(request.track!, file)"));
  assert.ok(music.includes('request.musicAction === "slicer"'));
});

console.log(`\n${passed}/9 Music sample library tests passed.`);
