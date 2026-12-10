#!/usr/bin/env node
"use strict";

const assert = require("node:assert/strict");
const {
  colorCorrectionGains,
  combineColorCorrectionGains,
  colorCorrectionMatrixValues,
  correctRgb
} = require("../src/video/color.ts");

let passed = 0;
function test(name, callback) {
  callback();
  passed += 1;
  console.log(`PASS ${passed}: ${name}`);
}

test("Neutral settings leave all RGB channels unchanged", () => {
  assert.deepEqual(colorCorrectionGains(), {
    red: 1, green: 1, blue: 1
  });
});

test("Exposure is expressed in stops", () => {
  assert.equal(colorCorrectionGains({ exposure: 1 }).red, 2);
  assert.equal(colorCorrectionGains({ exposure: -1 }).green, 0.5);
});

test("Temperature moves red and blue gains in opposite directions", () => {
  const warm = colorCorrectionGains({ temperature: 100 });
  const cool = colorCorrectionGains({ temperature: -100 });
  assert.ok(warm.red > 1 && warm.blue < 1);
  assert.ok(cool.red < 1 && cool.blue > 1);
  assert.equal(warm.green, 1);
});

test("Tint moves green against red and blue", () => {
  const magenta = colorCorrectionGains({ tint: 100 });
  const green = colorCorrectionGains({ tint: -100 });
  assert.ok(magenta.red > 1 && magenta.green < 1 && magenta.blue > 1);
  assert.ok(green.red < 1 && green.green > 1 && green.blue < 1);
});

test("Multiple correction layers combine multiplicatively", () => {
  const combined = combineColorCorrectionGains([
    { exposure: 1 },
    { temperature: 100 }
  ]);
  assert.equal(combined.red, 2.4);
  assert.equal(combined.green, 2);
  assert.equal(combined.blue, 1.6);
});

test("SVG color matrix is a valid 4x5 RGB gain matrix", () => {
  const values = colorCorrectionMatrixValues({
    red: 1.2, green: 0.8, blue: 1.1
  }).split(" ").map(Number);
  assert.equal(values.length, 20);
  assert.equal(values[0], 1.2);
  assert.equal(values[6], 0.8);
  assert.equal(values[12], 1.1);
  assert.equal(values[18], 1);
});

test("RGB correction clamps output channels to byte range", () => {
  assert.deepEqual(
    correctRgb(240, 128, 60, { exposure: 1 }),
    [255, 255, 120]
  );
});

test("Extreme input settings are clamped to supported ranges", () => {
  const gains = colorCorrectionGains({
    exposure: 99,
    temperature: -900,
    tint: 900
  });
  const bounded = colorCorrectionGains({
    exposure: 5,
    temperature: -100,
    tint: 100
  });
  assert.deepEqual(gains, bounded);
});

console.log(`\n${passed}/${passed} color correction tests passed.`);
