const assert = require("node:assert/strict");

(async () => {
  const { default: pvocLock } = await import("@audio/stretch-pvoc-lock");
  const sampleRate = 44100;
  const inputLength = sampleRate * 3;
  const left = new Float32Array(inputLength);
  const right = new Float32Array(inputLength);

  for (let index = 0; index < inputLength; index += 1) {
    const phase = 2 * Math.PI * 440 * index / sampleRate;
    left[index] = Math.sin(phase);
    right[index] = 0.4 * Math.sin(phase + 0.5);
  }

  const stretched = pvocLock([left, right], {
    factor: 1.25,
    together: true,
    sampleRate,
    frameSize: 2048,
    hopSize: 512,
  });

  assert.equal(stretched.length, 2);
  assert.equal(stretched[0].length, stretched[1].length);
  assert.ok(
    Math.abs(stretched[0].length / inputLength - 1.25) < 0.03,
    "output duration should be approximately 1.25 times the input",
  );

  const signal = stretched[0];
  const start = Math.floor(signal.length * 0.3);
  const end = Math.floor(signal.length * 0.7);
  let positiveCrossings = 0;
  for (let index = start + 1; index < end; index += 1) {
    if (signal[index - 1] <= 0 && signal[index] > 0) positiveCrossings += 1;
  }
  const measuredFrequency = positiveCrossings * sampleRate / (end - start);
  assert.ok(
    measuredFrequency > 420 && measuredFrequency < 460,
    `pitch should remain near 440 Hz, measured ${measuredFrequency.toFixed(1)} Hz`,
  );

  function rms(channel) {
    let sum = 0;
    for (let index = start; index < end; index += 1) {
      sum += channel[index] * channel[index];
    }
    return Math.sqrt(sum / (end - start));
  }

  const stereoLevelRatio = rms(stretched[1]) / Math.max(1e-9, rms(stretched[0]));
  assert.ok(
    stereoLevelRatio > 0.25 && stereoLevelRatio < 0.55,
    `stereo level ratio should remain near 0.4, got ${stereoLevelRatio.toFixed(3)}`,
  );

  console.log("PASS: linked stereo channels have matching stretched lengths");
  console.log("PASS: output duration follows the requested stretch factor");
  console.log(`PASS: pitch remains near 440 Hz (${measuredFrequency.toFixed(1)} Hz)`);
  console.log(`PASS: stereo channel balance remains near 0.4 (${stereoLevelRatio.toFixed(3)})`);
  console.log("\n4 audio clip warp DSP tests passed.");
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
