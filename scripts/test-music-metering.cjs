const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

const source = fs.readFileSync("src/music/metering.ts", "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;

const instance = { exports: {} };
new Function("module", "exports", compiled)(instance, instance.exports);

const {
  MUSIC_METER_FLOOR_DB,
  MUSIC_METER_CLIP_THRESHOLD,
  linearAmplitudeToDb,
  musicMeterDbToPercent,
  measureMusicAudioLevel,
  startMusicMeterSampling,
  MUSIC_METER_INTERVAL_MS,
} = instance.exports;

let passed = 0;

function test(name, callback) {
  callback();
  passed += 1;
  console.log(`PASS ${passed}: ${name}`);
}

function near(actual, expected, tolerance = 0.0001) {
  assert.ok(Math.abs(actual - expected) <= tolerance,
    `Expected ${actual} to be near ${expected}`);
}

test("Silence returns the configured meter floor", () => {
  const result = measureMusicAudioLevel(new Float32Array(128));
  assert.equal(result.peak, 0);
  assert.equal(result.rms, 0);
  assert.equal(result.peakDb, MUSIC_METER_FLOOR_DB);
  assert.equal(result.rmsDb, MUSIC_METER_FLOOR_DB);
  assert.equal(result.clipped, false);
});

test("Peak and RMS are measured independently", () => {
  const result = measureMusicAudioLevel([0.5, -0.5, 0.5, -0.5]);
  assert.equal(result.peak, 0.5);
  assert.equal(result.rms, 0.5);
  near(result.peakDb, -6.0205999);
  near(result.rmsDb, -6.0205999);
});

test("Transient peaks remain visible in peak measurement", () => {
  const result = measureMusicAudioLevel([1, 0, 0, 0]);
  assert.equal(result.peak, 1);
  assert.equal(result.rms, 0.5);
  assert.equal(result.clipped, true);
});

test("Clipping threshold detects near-full-scale samples", () => {
  assert.equal(measureMusicAudioLevel([MUSIC_METER_CLIP_THRESHOLD]).clipped, true);
  assert.equal(measureMusicAudioLevel([0.98]).clipped, false);
});

test("Over-range floating-point samples are preserved", () => {
  const result = measureMusicAudioLevel([1.25, -1.1]);
  assert.equal(result.peak, 1.25);
  assert.ok(result.peakDb > 0);
  assert.equal(result.clipped, true);
});

test("Non-finite samples are safely ignored", () => {
  const result = measureMusicAudioLevel([NaN, Infinity, -Infinity, 0.25]);
  assert.equal(result.peak, 0.25);
  near(result.rms, 0.125);
  assert.equal(result.clipped, false);
  assert.ok(Number.isFinite(result.rmsDb));
});

test("Empty sample collections safely return silence", () => {
  const result = measureMusicAudioLevel([]);
  assert.equal(result.peak, 0);
  assert.equal(result.rms, 0);
});

test("Amplitude conversion handles silence and full scale", () => {
  assert.equal(linearAmplitudeToDb(0), MUSIC_METER_FLOOR_DB);
  assert.equal(linearAmplitudeToDb(-1), MUSIC_METER_FLOOR_DB);
  assert.equal(linearAmplitudeToDb(Infinity), MUSIC_METER_FLOOR_DB);
  near(linearAmplitudeToDb(1), 0);
});

test("Meter percentage clamps the displayed range", () => {
  assert.equal(musicMeterDbToPercent(-60), 0);
  assert.equal(musicMeterDbToPercent(0), 100);
  assert.equal(musicMeterDbToPercent(-30), 50);
  assert.equal(musicMeterDbToPercent(-100), 0);
  assert.equal(musicMeterDbToPercent(10), 100);
  assert.equal(musicMeterDbToPercent(NaN), 0);
});


function makeScheduler() {
  let time = 0;
  let callback = null;
  let cleared = false;
  let interval = null;

  return {
    scheduler: {
      now: () => time,
      setInterval(fn, delay) {
        callback = fn;
        interval = delay;
        return 1;
      },
      clearInterval(id) {
        assert.equal(id, 1);
        cleared = true;
      },
    },
    tick(advance = 50) {
      time += advance;
      if (callback && !cleared) callback();
    },
    get interval() { return interval; },
    get cleared() { return cleared; },
  };
}

function makeAnalyser(initialSamples) {
  return {
    fftSize: 4,
    context: { state: "running" },
    samples: initialSamples,
    getFloatTimeDomainData(target) {
      target.fill(0);
      target.set(this.samples.slice(0, target.length));
    },
  };
}

test("Live sampler polls analyser frames at the configured 20 Hz cadence", () => {
  const scheduler = makeScheduler();
  const analyser = makeAnalyser([0.5, -0.5, 0.5, -0.5]);
  const readings = [];

  const sampler = startMusicMeterSampling(
    analyser,
    (reading) => readings.push(reading),
    scheduler.scheduler,
  );

  assert.equal(scheduler.interval, MUSIC_METER_INTERVAL_MS);
  scheduler.tick();

  assert.equal(readings.length, 1);
  near(readings[0].peakDb, -6.0205999);
  near(readings[0].rmsDb, -6.0205999);

  sampler.stop();
  assert.equal(scheduler.cleared, true);
});

test("Peak hold persists for one second while clipping latches", () => {
  const scheduler = makeScheduler();
  const analyser = makeAnalyser([1, 0, 0, 0]);
  const readings = [];

  const sampler = startMusicMeterSampling(
    analyser,
    (reading) => readings.push(reading),
    scheduler.scheduler,
  );

  scheduler.tick(0);
  assert.equal(readings.at(-1).clipped, true);
  near(readings.at(-1).peakHoldDb, 0);

  analyser.samples = [0.25, 0.25, 0.25, 0.25];
  scheduler.tick(500);
  near(readings.at(-1).peakHoldDb, 0);
  assert.equal(readings.at(-1).clipped, true);

  scheduler.tick(600);
  near(readings.at(-1).peakHoldDb, -12.0411998);
  assert.equal(readings.at(-1).clipped, true);

  sampler.clearClip();
  scheduler.tick(50);
  assert.equal(readings.at(-1).clipped, false);

  sampler.stop();
});

test("Suspended audio contexts report silence and resume metering", () => {
  const scheduler = makeScheduler();
  const analyser = makeAnalyser([0.5, 0.5, 0.5, 0.5]);
  const readings = [];

  const sampler = startMusicMeterSampling(
    analyser,
    (reading) => readings.push(reading),
    scheduler.scheduler,
  );

  analyser.context.state = "suspended";
  scheduler.tick();
  assert.equal(readings.at(-1).peakDb, MUSIC_METER_FLOOR_DB);

  analyser.context.state = "running";
  scheduler.tick();
  near(readings.at(-1).peakDb, -6.0205999);

  sampler.stop();
});

test("Sampler cleanup prevents further reads or notifications", () => {
  const scheduler = makeScheduler();
  const analyser = makeAnalyser([0.5, 0.5, 0.5, 0.5]);
  const readings = [];

  const sampler = startMusicMeterSampling(
    analyser,
    (reading) => readings.push(reading),
    scheduler.scheduler,
  );

  scheduler.tick();
  sampler.stop();

  const count = readings.length;
  scheduler.tick();
  assert.equal(readings.length, count);
  assert.equal(scheduler.cleared, true);
});

console.log(`\n${passed} music metering tests passed; 0 failed.`);
