const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const net = require("node:net");
const { spawn, execFileSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const FFMPEG = process.env.KATZ_FFMPEG_PATH || "ffmpeg";
const FFPROBE = process.env.KATZ_FFPROBE_PATH || "ffprobe";
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function check(condition, message) {
  assert.ok(condition, message);
  console.log(`  PASS ${message}`);
}

async function freePort() {
  const probe = net.createServer();
  await new Promise((resolve, reject) => {
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", resolve);
  });
  const port = probe.address().port;
  await new Promise(resolve => probe.close(resolve));
  return port;
}

async function waitForServer(child, url) {
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) {
      throw new Error(`Video service exited with code ${child.exitCode}`);
    }
    try {
      const response = await fetch(`${url}/api/health`, {
        signal: AbortSignal.timeout(1000)
      });
      if (response.ok) return response.json();
    } catch {}
    await wait(150);
  }
  throw new Error("Video service did not become ready.");
}

async function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  await new Promise(resolve => {
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      resolve();
    }, 3000);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
    child.kill("SIGTERM");
  });
}

function runFfmpeg(args, options = {}) {
  return execFileSync(FFMPEG, [
    "-hide_banner", "-loglevel", "error", ...args
  ], { stdio: "pipe", ...options });
}

function pixelAt(file, time, x = 32, y = 32) {
  const raw = runFfmpeg([
    "-i", file,
    "-ss", String(time),
    "-frames:v", "1",
    "-vf", `crop=2:2:${x}:${y},format=rgb24`,
    "-f", "rawvideo", "pipe:1"
  ]);
  assert.equal(raw.length, 12, "Expected a decoded 2x2 RGB sample");

  const average = channel => {
    let total = 0;
    for (let i = 0; i < 4; i++) total += raw[i * 3 + channel];
    return total / 4;
  };

  return {
    r: average(0),
    g: average(1),
    b: average(2)
  };
}

function countBrightPixels(file, time) {
  const raw = runFfmpeg([
    "-ss", String(time),
    "-i", file,
    "-frames:v", "1",
    "-vf", "format=rgb24",
    "-f", "rawvideo", "pipe:1"
  ]);

  assert.equal(raw.length, 64 * 64 * 3, "Expected a decoded 64x64 RGB frame");

  let count = 0;
  for (let i = 0; i < raw.length; i += 3) {
    if (raw[i] > 205 && raw[i + 1] > 205 && raw[i + 2] > 205) {
      count++;
    }
  }
  return count;
}

async function exportEffectClip(baseUrl, clip, outputPath, label) {
  const response = await fetch(`${baseUrl}/api/export`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      settings: {
        width: 64, height: 64, fps: 10,
        bitrate: 2, codec: "h264", hardware: false
      },
      clips: [clip]
    })
  });

  const created = await response.json();
  assert.equal(response.status, 202, `${label}: ${JSON.stringify(created)}`);

  let job;
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    const status = await fetch(`${baseUrl}/api/jobs/${created.id}`);
    assert.equal(status.status, 200);
    job = await status.json();
    if (job.status === "completed") break;
    if (["failed", "error", "cancelled"].includes(job.status)) {
      throw new Error(`${label}: ${job.error || job.status}`);
    }
    await wait(250);
  }

  assert.equal(job?.status, "completed", `${label} export timed out`);
  const download = await fetch(`${baseUrl}/api/exports/${created.id}`);
  assert.equal(download.status, 200);
  fs.writeFileSync(outputPath, Buffer.from(await download.arrayBuffer()));
  assert.ok(fs.statSync(outputPath).size > 1000, `${label} output is non-empty`);
  return outputPath;
}

function audioRmsAt(file, time) {
  const raw = runFfmpeg([
    "-ss", String(time),
    "-i", file,
    "-t", "0.12",
    "-map", "0:a:0",
    "-ac", "1",
    "-ar", "8000",
    "-f", "f32le",
    "pipe:1"
  ]);

  const count = Math.floor(raw.length / 4);
  assert.ok(count > 100, "Expected decoded audio samples");

  let sum = 0;
  for (let i = 0; i < count; i++) {
    const sample = raw.readFloatLE(i * 4);
    sum += sample * sample;
  }
  return Math.sqrt(sum / count);
}

async function main() {
  let tempRoot;
  let server;
  let serverLog = "";

  try {
    console.log("\n[1/6] Preparing isolated export test");

    tempRoot = fs.mkdtempSync(
      path.join(os.tmpdir(), "katz-nested-export-")
    );
    const tempHome = path.join(tempRoot, "home");
    const fixtures = path.join(tempRoot, "fixtures");
    fs.mkdirSync(tempHome, { recursive: true });
    fs.mkdirSync(fixtures, { recursive: true });

    const port = await freePort();
    const baseUrl = `http://127.0.0.1:${port}`;

    server = spawn(process.execPath, ["server/video-server.mjs"], {
      cwd: root,
      env: {
        ...process.env,
        HOME: tempHome,
        KATZ_API_PORT: String(port),
        KATZ_FFMPEG_PATH: FFMPEG,
        KATZ_FFPROBE_PATH: FFPROBE
      },
      stdio: ["ignore", "pipe", "pipe"]
    });

    server.stdout.on("data", chunk => {
      serverLog += chunk.toString();
    });
    server.stderr.on("data", chunk => {
      serverLog += chunk.toString();
    });

    const health = await waitForServer(server, baseUrl);
    check(health.ok === true, "Isolated video service is healthy");

    console.log("\n[2/6] Generating deterministic media fixtures");

    const imagePath = path.join(fixtures, "nested-red.png");
    const blueImagePath = path.join(fixtures, "nested-blue.png");
    const grayImagePath = path.join(fixtures, "nested-neutral-gray.png");
    const audioPath = path.join(fixtures, "nested-tone.wav");
    const stripePath = path.join(fixtures, "effect-stripe.png");

    runFfmpeg([
      "-f", "lavfi",
      "-i", "color=c=red:s=64x64:r=10:d=1",
      "-frames:v", "1",
      "-threads", "1",
      "-y", imagePath
    ]);

    runFfmpeg([
      "-f", "lavfi",
      "-i", "color=c=blue:s=64x64:r=10:d=1",
      "-frames:v", "1",
      "-threads", "1",
      "-y", blueImagePath
    ]);

    runFfmpeg([
      "-f", "lavfi",
      "-i", "color=c=gray:s=64x64:r=10:d=1",
      "-frames:v", "1",
      "-threads", "1",
      "-y", grayImagePath
    ]);

    runFfmpeg([
      "-f", "lavfi",
      "-i", "color=c=black:s=64x64:r=10:d=1,drawbox=x=30:y=0:w=4:h=64:color=white:t=fill",
      "-frames:v", "1",
      "-threads", "1",
      "-y", stripePath
    ]);

    runFfmpeg([
      "-f", "lavfi",
      "-i", "sine=frequency=440:sample_rate=48000:duration=1",
      "-ar", "48000",
      "-ac", "1",
      "-c:a", "pcm_s16le",
      "-y", audioPath
    ]);

    check(fs.statSync(imagePath).size > 0, "Generated red PNG fixture");
    check(fs.statSync(blueImagePath).size > 0, "Generated blue PNG fixture");
    check(fs.statSync(grayImagePath).size > 0, "Generated neutral gray PNG fixture");
    check(fs.statSync(audioPath).size > 0, "Generated sine-wave WAV fixture");

    console.log("\n[3/6] Uploading fixtures to the real media service");

    async function upload(file, name, mime) {
      const response = await fetch(
        `${baseUrl}/api/media?name=${encodeURIComponent(name)}`,
        {
          method: "POST",
          headers: { "X-File-Type": mime },
          body: fs.readFileSync(file)
        }
      );
      const data = await response.json();
      assert.equal(response.status, 201, JSON.stringify(data));
      return data;
    }

    const image = await upload(imagePath, "nested-red.png", "image/png");
    const blueImage = await upload(blueImagePath, "nested-blue.png", "image/png");
    const grayImage = await upload(grayImagePath, "nested-neutral-gray.png", "image/png");
    const audio = await upload(audioPath, "nested-tone.wav", "audio/wav");
    const stripe = await upload(stripePath, "effect-stripe.png", "image/png");

    check(image.kind === "image", "Red PNG registered as an image asset");
    check(blueImage.kind === "image", "Blue PNG registered as an image asset");
    check(grayImage.kind === "image", "Neutral gray PNG registered as an image asset");
    check(audio.kind === "audio", "WAV registered as an audio asset");
    check(stripe.kind === "image", "Hard-edge blur fixture registered");

    console.log("\n[4/6] Exporting flattened nested child clips");

    // These are the flattened child records produced by nesting.ts.
    // The inherited animation clock starts at the containing parent.
    const parentFrames = [
      {
        time: 0,
        x: 0,
        y: 0,
        scale: 0.5,
        opacity: 1,
        volume: 1,
        easing: "linear"
      },
      {
        time: 1,
        x: 20,
        y: 0,
        scale: 0.5,
        opacity: 0.1,
        volume: 0.1,
        easing: "linear"
      }
    ];

    const inheritedLayer = {
      offset: 0,
      keyframes: parentFrames
    };

    const clips = [
      {
        id: "nested-visual-child",
        assetId: image.id,
        start: 0,
        duration: 1,
        sourceStart: 0,
        track: 0,
        role: "visual",
        volume: 1,
        includeAudio: false,
        fadeIn: 0.25,
        fadeOut: 0.25,
        keyframes: [],
        inheritedVolumeScale: 1,
        inheritedAnimations: [inheritedLayer]
      },
      {
        id: "nested-audio-child",
        assetId: audio.id,
        start: 0,
        duration: 1,
        sourceStart: 0,
        track: 1,
        role: "audio",
        volume: 1,
        includeAudio: true,
        keyframes: [],
        inheritedVolumeScale: 1,
        inheritedAnimations: [inheritedLayer]
      }
    ];

    const exportResponse = await fetch(`${baseUrl}/api/export`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        settings: {
          width: 64,
          height: 64,
          fps: 10,
          bitrate: 2,
          codec: "h264",
          hardware: false
        },
        clips
      })
    });

    const created = await exportResponse.json();
    assert.equal(
      exportResponse.status,
      202,
      `Export request failed: ${JSON.stringify(created)}`
    );
    assert.ok(created.id, "Export response contains a job ID");
    check(true, "Real nested export job accepted");

    console.log("\n[5/6] Waiting for FFmpeg and downloading the MP4");

    let job;
    const deadline = Date.now() + 60000;

    while (Date.now() < deadline) {
      const response = await fetch(`${baseUrl}/api/jobs/${created.id}`);
      assert.equal(response.status, 200);
      job = await response.json();

      if (job.status === "completed") break;
      if (["failed", "error", "cancelled"].includes(job.status)) {
        throw new Error(
          `FFmpeg export ${job.status}: ${job.error || "No error detail"}`
        );
      }
      await wait(250);
    }

    assert.equal(
      job?.status,
      "completed",
      `Export timed out or did not complete: ${JSON.stringify(job)}`
    );
    check(true, "FFmpeg completed the nested export");

    const download = await fetch(`${baseUrl}/api/exports/${created.id}`);
    assert.equal(download.status, 200);

    const outputPath = path.join(tempRoot, "nested-output.mp4");
    fs.writeFileSync(
      outputPath,
      Buffer.from(await download.arrayBuffer())
    );
    check(fs.statSync(outputPath).size > 1000, "Downloaded MP4 is non-empty");

    console.log("\n[6/6] Inspecting rendered video and audio");

    const probe = JSON.parse(execFileSync(FFPROBE, [
      "-v", "error",
      "-show_entries", "stream=codec_type",
      "-show_entries", "format=duration",
      "-of", "json",
      outputPath
    ], { encoding: "utf8" }));

    const streamTypes = probe.streams.map(stream => stream.codec_type);
    check(streamTypes.includes("video"), "Rendered MP4 contains a video stream");
    check(streamTypes.includes("audio"), "Rendered MP4 contains an audio stream");

    const duration = Number(probe.format.duration);
    check(
      duration >= 0.9 && duration <= 1.3,
      `Rendered duration is correct (${duration.toFixed(3)}s)`
    );

    const earlyPixel = pixelAt(outputPath, 0.3);
    const latePixel = pixelAt(outputPath, 0.75);

    check(
      earlyPixel.r > 150 && latePixel.r < 110,
      `Parent opacity animation is visible in rendered frames (R ${earlyPixel.r} → ${latePixel.r})`
    );

    const fadeStartPixel = pixelAt(outputPath, 0.05);
    const fadeMiddlePixel = pixelAt(outputPath, 0.4);
    const fadeEndPixel = pixelAt(outputPath, 0.9);
    check(
      fadeStartPixel.r < fadeMiddlePixel.r * 0.6 &&
      fadeStartPixel.r > 10 &&
      fadeEndPixel.r < fadeMiddlePixel.r * 0.2,
      `Clip fade-in and fade-out are visible in rendered frames (R ${fadeStartPixel.r} → ${fadeMiddlePixel.r} → ${fadeEndPixel.r})`
    );

    const earlyLeft = pixelAt(outputPath, 0.3, 20, 32);
    const lateLeft = pixelAt(outputPath, 0.82, 20, 32);
    const lateInside = pixelAt(outputPath, 0.82, 40, 32);
    const lateOutside = pixelAt(outputPath, 0.82, 62, 32);

    check(
      earlyLeft.r > 150 &&
      lateLeft.r < 15 &&
      lateInside.r > 15 &&
      lateOutside.r < 15,
      "Parent position and scale change the rendered image bounds"
    );



    console.log("\n[Title] Rendering and inspecting an editable title overlay");

    const titleResponse = await fetch(`${baseUrl}/api/export`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        settings: {
          width: 64,
          height: 64,
          fps: 10,
          bitrate: 2,
          codec: "h264",
          hardware: false
        },
        clips: [
          {
            id: "title-red-background",
            assetId: image.id,
            start: 0,
            duration: 1,
            sourceStart: 0,
            track: 0,
            role: "visual",
            volume: 1,
            includeAudio: false
          },
          {
            id: "title-overlay",
            assetId: "",
            title: {
              text: "KATZ",
              fontFamily: "DejaVu Sans",
              fontSize: 24,
              color: "#ffffff",
              align: "center",
              verticalAlign: "center",
              backgroundEnabled: false,
              backgroundColor: "#000000"
            },
            start: 0,
            duration: 1,
            sourceStart: 0,
            track: 1,
            role: "visual",
            volume: 1,
            includeAudio: false
          }
        ]
      })
    });

    const titleCreated = await titleResponse.json();
    assert.equal(
      titleResponse.status,
      202,
      `Title export request failed: ${JSON.stringify(titleCreated)}`
    );
    check(true, "Real editable-title export job accepted");

    let titleJob;
    const titleDeadline = Date.now() + 60000;
    while (Date.now() < titleDeadline) {
      const response = await fetch(`${baseUrl}/api/jobs/${titleCreated.id}`);
      assert.equal(response.status, 200);
      titleJob = await response.json();

      if (titleJob.status === "completed") break;
      if (["failed", "error", "cancelled"].includes(titleJob.status)) {
        throw new Error(
          `Title FFmpeg export ${titleJob.status}: ${
            titleJob.error || "No error detail"
          }`
        );
      }
      await wait(250);
    }

    assert.equal(
      titleJob?.status,
      "completed",
      `Title export timed out: ${JSON.stringify(titleJob)}`
    );

    const titleDownload = await fetch(
      `${baseUrl}/api/exports/${titleCreated.id}`
    );
    assert.equal(titleDownload.status, 200);

    const titleOutputPath = path.join(tempRoot, "title-output.mp4");
    fs.writeFileSync(
      titleOutputPath,
      Buffer.from(await titleDownload.arrayBuffer())
    );
    check(
      fs.statSync(titleOutputPath).size > 1000,
      "Title-overlay MP4 is non-empty"
    );

    const brightTitlePixels = countBrightPixels(titleOutputPath, 0.5);
    check(
      brightTitlePixels > 5,
      `White title text is visible in the rendered frame (${brightTitlePixels} bright pixels)`
    );

    const titleBackgroundPixel = pixelAt(titleOutputPath, 0.5, 6, 6);
    check(
      titleBackgroundPixel.r > 140 &&
      titleBackgroundPixel.g < 100 &&
      titleBackgroundPixel.b < 100,
      "Transparent title layer preserves the underlying red footage"
    );


    console.log("\n[Effects] Verifying rendered brightness, contrast, saturation and blur");

    const redEffectClip = {
      id: "effect-red",
      assetId: image.id,
      start: 0,
      duration: 1,
      sourceStart: 0,
      track: 0,
      role: "visual",
      volume: 1,
      includeAudio: false
    };
    const grayEffectClip = {
      ...redEffectClip,
      id: "effect-neutral-gray",
      assetId: grayImage.id
    };

    const grayPath = await exportEffectClip(
      baseUrl,
      {
        ...redEffectClip,
        effects: { brightness: 0, contrast: 100, saturation: 0, blur: 0 }
      },
      path.join(tempRoot, "effect-gray.mp4"),
      "Saturation"
    );
    const gray = pixelAt(grayPath, 0.5);
    const grayRange = Math.max(gray.r, gray.g, gray.b) -
      Math.min(gray.r, gray.g, gray.b);
    check(
      grayRange < 20 && gray.r > 20,
      `Saturation 0% produces grayscale output (channel range ${grayRange.toFixed(1)})`
    );

    const darkPath = await exportEffectClip(
      baseUrl,
      {
        ...redEffectClip,
        effects: { brightness: -100, contrast: 100, saturation: 100, blur: 0 }
      },
      path.join(tempRoot, "effect-dark.mp4"),
      "Brightness"
    );
    const dark = pixelAt(darkPath, 0.5);
    check(
      Math.max(dark.r, dark.g, dark.b) < 18,
      `Brightness -100% produces black output (max channel ${Math.round(Math.max(dark.r, dark.g, dark.b))})`
    );

    const exposureDownPath = await exportEffectClip(
      baseUrl,
      {
        ...redEffectClip,
        effects: { exposure: -1 }
      },
      path.join(tempRoot, "effect-exposure-down.mp4"),
      "Exposure -1 stop"
    );
    const exposureDown = pixelAt(exposureDownPath, 0.5);
    check(
      exposureDown.r > 65 && exposureDown.r < 210 &&
      exposureDown.r > exposureDown.g * 1.6,
      `Exposure -1 stop reduces red-channel light output (${exposureDown.r.toFixed(1)})`
    );

    const coolBalancePath = await exportEffectClip(
      baseUrl,
      {
        ...grayEffectClip,
        effects: { temperature: -100 }
      },
      path.join(tempRoot, "effect-temperature-cool.mp4"),
      "Cool white balance"
    );
    const warmBalancePath = await exportEffectClip(
      baseUrl,
      {
        ...grayEffectClip,
        effects: { temperature: 100 }
      },
      path.join(tempRoot, "effect-temperature-warm.mp4"),
      "Warm white balance"
    );
    const coolBalance = pixelAt(coolBalancePath, 0.5);
    const warmBalance = pixelAt(warmBalancePath, 0.5);
    check(
      coolBalance.r + 25 < warmBalance.r &&
      coolBalance.b > warmBalance.b + 25,
      `Temperature shifts red and blue in opposite directions (R ${coolBalance.r.toFixed(1)} → ${warmBalance.r.toFixed(1)}, B ${coolBalance.b.toFixed(1)} → ${warmBalance.b.toFixed(1)})`
    );

    const greenTintPath = await exportEffectClip(
      baseUrl,
      {
        ...grayEffectClip,
        effects: { tint: -100 }
      },
      path.join(tempRoot, "effect-tint-green.mp4"),
      "Green tint"
    );
    const magentaTintPath = await exportEffectClip(
      baseUrl,
      {
        ...grayEffectClip,
        effects: { tint: 100 }
      },
      path.join(tempRoot, "effect-tint-magenta.mp4"),
      "Magenta tint"
    );
    const greenTint = pixelAt(greenTintPath, 0.5);
    const magentaTint = pixelAt(magentaTintPath, 0.5);
    check(
      greenTint.g > magentaTint.g + 30,
      `Tint shifts green-channel gain from green toward magenta (${greenTint.g.toFixed(1)} → ${magentaTint.g.toFixed(1)})`
    );

    const inheritedDarkPath = await exportEffectClip(
      baseUrl,
      {
        ...redEffectClip,
        inheritedEffects: [
          { brightness: -100, contrast: 100, saturation: 100, blur: 0 }
        ]
      },
      path.join(tempRoot, "effect-inherited-dark.mp4"),
      "Nested parent brightness"
    );
    const inheritedDark = pixelAt(inheritedDarkPath, 0.5);
    check(
      Math.max(inheritedDark.r, inheritedDark.g, inheritedDark.b) < 18,
      `Inherited parent brightness renders black (max channel ${Math.round(
        Math.max(inheritedDark.r, inheritedDark.g, inheritedDark.b)
      )})`
    );

    const animatedBrightnessFrames = [
      { time: 0, brightness: 0, contrast: 100, saturation: 100, blur: 0 },
      { time: 1, brightness: -100, contrast: 100, saturation: 100, blur: 0 }
    ];

    const animatedBrightnessPath = await exportEffectClip(
      baseUrl,
      { ...redEffectClip, effectKeyframes: animatedBrightnessFrames },
      path.join(tempRoot, "effect-animated-brightness.mp4"),
      "Animated brightness"
    );
    const brightEarly = pixelAt(animatedBrightnessPath, 0.1);
    const brightLate = pixelAt(animatedBrightnessPath, 0.8);
    check(
      brightEarly.r > brightLate.r + 70 && brightLate.r < 100,
      `Animated brightness changes over time (R ${brightEarly.r.toFixed(1)} → ${brightLate.r.toFixed(1)})`
    );

    const inheritedAnimatedPath = await exportEffectClip(
      baseUrl,
      {
        ...redEffectClip,
        inheritedEffectAnimations: [{
          offset: 0,
          effects: { brightness: 0, contrast: 100, saturation: 100, blur: 0 },
          keyframes: animatedBrightnessFrames
        }]
      },
      path.join(tempRoot, "effect-inherited-animated-brightness.mp4"),
      "Inherited animated brightness"
    );
    const inheritedEarly = pixelAt(inheritedAnimatedPath, 0.1);
    const inheritedLate = pixelAt(inheritedAnimatedPath, 0.8);
    check(
      inheritedEarly.r > inheritedLate.r + 70 && inheritedLate.r < 100,
      `Inherited parent brightness animates (R ${inheritedEarly.r.toFixed(1)} → ${inheritedLate.r.toFixed(1)})`
    );

    const animatedExposurePath = await exportEffectClip(
      baseUrl,
      {
        ...redEffectClip,
        effectKeyframes: [
          {
            time: 0, brightness: 0, contrast: 100, saturation: 100, blur: 0,
            exposure: 0, temperature: 0, tint: 0
          },
          {
            time: 1, brightness: 0, contrast: 100, saturation: 100, blur: 0,
            exposure: -1, temperature: 0, tint: 0
          }
        ]
      },
      path.join(tempRoot, "effect-animated-exposure.mp4"),
      "Animated exposure"
    );
    const exposureEarly = pixelAt(animatedExposurePath, 0.1);
    const exposureLate = pixelAt(animatedExposurePath, 0.8);
    check(
      exposureEarly.r > exposureLate.r + 35,
      `Animated exposure darkens over time (${exposureEarly.r.toFixed(1)} → ${exposureLate.r.toFixed(1)})`
    );

    const animatedTemperaturePath = await exportEffectClip(
      baseUrl,
      {
        ...grayEffectClip,
        effectKeyframes: [
          {
            time: 0, brightness: 0, contrast: 100, saturation: 100, blur: 0,
            exposure: 0, temperature: -100, tint: 0
          },
          {
            time: 1, brightness: 0, contrast: 100, saturation: 100, blur: 0,
            exposure: 0, temperature: 100, tint: 0
          }
        ]
      },
      path.join(tempRoot, "effect-animated-temperature.mp4"),
      "Animated temperature"
    );
    const temperatureEarly = pixelAt(animatedTemperaturePath, 0.1);
    const temperatureLate = pixelAt(animatedTemperaturePath, 0.8);
    check(
      temperatureEarly.r + 18 < temperatureLate.r,
      `Animated temperature shifts from cool to warm (${temperatureEarly.r.toFixed(1)} → ${temperatureLate.r.toFixed(1)})`
    );

    const animatedTintPath = await exportEffectClip(
      baseUrl,
      {
        ...grayEffectClip,
        effectKeyframes: [
          {
            time: 0, brightness: 0, contrast: 100, saturation: 100, blur: 0,
            exposure: 0, temperature: 0, tint: -100
          },
          {
            time: 1, brightness: 0, contrast: 100, saturation: 100, blur: 0,
            exposure: 0, temperature: 0, tint: 100
          }
        ]
      },
      path.join(tempRoot, "effect-animated-tint.mp4"),
      "Animated tint"
    );
    const tintEarly = pixelAt(animatedTintPath, 0.1);
    const tintLate = pixelAt(animatedTintPath, 0.8);
    check(
      tintEarly.g > tintLate.g + 30,
      `Animated tint shifts green-channel output toward magenta (${tintEarly.g.toFixed(1)} → ${tintLate.g.toFixed(1)})`
    );

    const animatedContrastPath = await exportEffectClip(
      baseUrl,
      {
        ...redEffectClip,
        effectKeyframes: [
          { time: 0, brightness: 0, contrast: 100, saturation: 100, blur: 0 },
          { time: 1, brightness: 0, contrast: 0, saturation: 100, blur: 0 }
        ]
      },
      path.join(tempRoot, "effect-animated-contrast.mp4"),
      "Animated contrast"
    );
    const contrastEarly = pixelAt(animatedContrastPath, 0.1);
    const contrastLate = pixelAt(animatedContrastPath, 0.8);
    check(
      contrastEarly.r > contrastLate.r + 50 &&
      contrastLate.r > 120 && contrastLate.r < 190,
      `Animated contrast moves toward mid-gray (R ${contrastEarly.r.toFixed(1)} → ${contrastLate.r.toFixed(1)})`
    );

    const animatedSaturationPath = await exportEffectClip(
      baseUrl,
      {
        ...redEffectClip,
        effectKeyframes: [
          { time: 0, brightness: 0, contrast: 100, saturation: 100, blur: 0 },
          { time: 1, brightness: 0, contrast: 100, saturation: 0, blur: 0 }
        ]
      },
      path.join(tempRoot, "effect-animated-saturation.mp4"),
      "Animated saturation"
    );
    const saturationEarly = pixelAt(animatedSaturationPath, 0.1);
    const saturationLate = pixelAt(animatedSaturationPath, 0.9);
    const saturationRange = sample =>
      Math.max(sample.r, sample.g, sample.b) -
      Math.min(sample.r, sample.g, sample.b);
    check(
      saturationRange(saturationEarly) > saturationRange(saturationLate) + 70,
      `Animated saturation reduces channel spread (${saturationRange(saturationEarly).toFixed(1)} → ${saturationRange(saturationLate).toFixed(1)})`
    );

    const flatContrastPath = await exportEffectClip(
      baseUrl,
      {
        ...redEffectClip,
        effects: { brightness: 0, contrast: 0, saturation: 100, blur: 0 }
      },
      path.join(tempRoot, "effect-flat-contrast.mp4"),
      "Contrast"
    );
    const flatContrast = pixelAt(flatContrastPath, 0.5);
    const contrastRange = Math.max(
      flatContrast.r, flatContrast.g, flatContrast.b
    ) - Math.min(flatContrast.r, flatContrast.g, flatContrast.b);
    check(
      contrastRange < 20 &&
      flatContrast.r > 95 && flatContrast.r < 160,
      `Contrast 0% flattens RGB toward mid-gray (R ${flatContrast.r.toFixed(1)})`
    );

    const stripeClip = {
      id: "effect-stripe",
      assetId: stripe.id,
      start: 0,
      duration: 1,
      sourceStart: 0,
      track: 0,
      role: "visual",
      volume: 1,
      includeAudio: false
    };

    const sharpPath = await exportEffectClip(
      baseUrl,
      stripeClip,
      path.join(tempRoot, "effect-sharp.mp4"),
      "Unfiltered edge"
    );
    const blurredPath = await exportEffectClip(
      baseUrl,
      {
        ...stripeClip,
        effects: { brightness: 0, contrast: 100, saturation: 100, blur: 6 }
      },
      path.join(tempRoot, "effect-blurred.mp4"),
      "Gaussian blur"
    );

    const sharpEdge = pixelAt(sharpPath, 0.5, 26, 32);
    const blurredEdge = pixelAt(blurredPath, 0.5, 26, 32);
    const sharpLevel = Math.max(sharpEdge.r, sharpEdge.g, sharpEdge.b);
    const blurredLevel = Math.max(blurredEdge.r, blurredEdge.g, blurredEdge.b);

    check(
      blurredLevel > sharpLevel + 8,
      `Blur spreads light beyond the original edge (${sharpLevel.toFixed(1)} → ${blurredLevel.toFixed(1)})`
    );

    const animatedBlurPath = await exportEffectClip(
      baseUrl,
      {
        ...stripeClip,
        effectKeyframes: [
          { time: 0, brightness: 0, contrast: 100, saturation: 100, blur: 0 },
          { time: 1, brightness: 0, contrast: 100, saturation: 100, blur: 8 }
        ]
      },
      path.join(tempRoot, "effect-animated-blur.mp4"),
      "Animated Gaussian blur"
    );
    const animatedBlurEarly = pixelAt(animatedBlurPath, 0.1, 26, 32);
    const animatedBlurLate = pixelAt(animatedBlurPath, 0.8, 26, 32);
    const earlyLevel = Math.max(
      animatedBlurEarly.r, animatedBlurEarly.g, animatedBlurEarly.b
    );
    const lateLevel = Math.max(
      animatedBlurLate.r, animatedBlurLate.g, animatedBlurLate.b
    );
    check(
      lateLevel > earlyLevel + 8,
      `Animated blur increases edge spread (${earlyLevel.toFixed(1)} → ${lateLevel.toFixed(1)})`
    );


    console.log("\n[Transition] Rendering and inspecting a real cross-dissolve");

    const dissolveResponse = await fetch(`${baseUrl}/api/export`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        settings: {
          width: 64,
          height: 64,
          fps: 10,
          bitrate: 2,
          codec: "h264",
          hardware: false
        },
        clips: [
          {
            id: "dissolve-red-outgoing",
            assetId: image.id,
            start: 0,
            duration: 1,
            sourceStart: 0,
            track: 0,
            role: "visual",
            volume: 1,
            includeAudio: false
          },
          {
            id: "dissolve-blue-incoming",
            assetId: blueImage.id,
            start: 0.5,
            duration: 1.5,
            sourceStart: 0,
            track: 0,
            role: "visual",
            volume: 1,
            includeAudio: false,
            crossDissolveIn: 0.5
          }
        ]
      })
    });

    const dissolveCreated = await dissolveResponse.json();
    assert.equal(
      dissolveResponse.status,
      202,
      `Cross-dissolve export request failed: ${JSON.stringify(dissolveCreated)}`
    );
    check(true, "Real cross-dissolve export job accepted");

    let dissolveJob;
    const dissolveDeadline = Date.now() + 60000;
    while (Date.now() < dissolveDeadline) {
      const response = await fetch(`${baseUrl}/api/jobs/${dissolveCreated.id}`);
      assert.equal(response.status, 200);
      dissolveJob = await response.json();

      if (dissolveJob.status === "completed") break;
      if (["failed", "error", "cancelled"].includes(dissolveJob.status)) {
        throw new Error(
          `Cross-dissolve FFmpeg export ${dissolveJob.status}: ${
            dissolveJob.error || "No error detail"
          }`
        );
      }
      await wait(250);
    }

    assert.equal(
      dissolveJob?.status,
      "completed",
      `Cross-dissolve export timed out: ${JSON.stringify(dissolveJob)}`
    );
    check(true, "FFmpeg completed the cross-dissolve export");

    const dissolveDownload = await fetch(
      `${baseUrl}/api/exports/${dissolveCreated.id}`
    );
    assert.equal(dissolveDownload.status, 200);

    const dissolveOutputPath = path.join(tempRoot, "cross-dissolve-output.mp4");
    fs.writeFileSync(
      dissolveOutputPath,
      Buffer.from(await dissolveDownload.arrayBuffer())
    );
    check(
      fs.statSync(dissolveOutputPath).size > 1000,
      "Cross-dissolve MP4 is non-empty"
    );

    const dissolveStartPixel = pixelAt(dissolveOutputPath, 0.25);
    const dissolveMiddlePixel = pixelAt(dissolveOutputPath, 0.75);
    const dissolveEndPixel = pixelAt(dissolveOutputPath, 1.25);

    check(
      dissolveStartPixel.r > 150 && dissolveStartPixel.b < 60,
      `Outgoing red clip is visible before the transition (R ${dissolveStartPixel.r}, B ${dissolveStartPixel.b})`
    );
    check(
      dissolveMiddlePixel.r > 60 &&
      dissolveMiddlePixel.b > 60 &&
      Math.abs(dissolveMiddlePixel.r - dissolveMiddlePixel.b) < 70,
      `The overlap frame blends red and blue (R ${dissolveMiddlePixel.r}, B ${dissolveMiddlePixel.b})`
    );
    check(
      dissolveEndPixel.b > 150 && dissolveEndPixel.r < 60,
      `Incoming blue clip is fully visible after the transition (R ${dissolveEndPixel.r}, B ${dissolveEndPixel.b})`
    );

    const earlyRms = audioRmsAt(outputPath, 0.15);
    const lateRms = audioRmsAt(outputPath, 0.75);

    check(
      earlyRms > 0.005 && lateRms < earlyRms * 0.65,
      `Parent volume animation is present in rendered audio (${earlyRms.toFixed(4)} → ${lateRms.toFixed(4)})`
    );

    async function exportTransitionFixture(clips, fileName, label, fps = 10) {
      const response = await fetch(`${baseUrl}/api/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          settings: {
            width: 64,
            height: 64,
            fps,
            bitrate: 2,
            codec: "h264",
            hardware: false
          },
          clips
        })
      });

      const created = await response.json();
      assert.equal(
        response.status,
        202,
        `${label} export request failed: ${JSON.stringify(created)}`
      );

      let job;
      const deadline = Date.now() + 60000;

      while (Date.now() < deadline) {
        const statusResponse = await fetch(
          `${baseUrl}/api/jobs/${created.id}`
        );
        assert.equal(statusResponse.status, 200);
        job = await statusResponse.json();

        if (job.status === "completed") break;
        if (["failed", "error", "cancelled"].includes(job.status)) {
          throw new Error(
            `${label} export ${job.status}: ${job.error || "No error detail"}`
          );
        }
        await wait(250);
      }

      assert.equal(
        job?.status,
        "completed",
        `${label} export timed out: ${JSON.stringify(job)}`
      );

      const download = await fetch(`${baseUrl}/api/exports/${created.id}`);
      assert.equal(download.status, 200);

      const outputPath = path.join(tempRoot, fileName);
      fs.writeFileSync(
        outputPath,
        Buffer.from(await download.arrayBuffer())
      );
      check(
        fs.statSync(outputPath).size > 1000,
        `${label} produced a non-empty MP4`
      );

      return outputPath;
    }

    console.log("\\n[Transition] Testing fade-through-black in real FFmpeg output");

    const fadeThroughBlackPath = await exportTransitionFixture([
      {
        id: "black-red-outgoing",
        assetId: image.id,
        start: 0,
        duration: 1,
        sourceStart: 0,
        track: 0,
        role: "visual",
        volume: 1,
        includeAudio: false,
        transitionOutType: "fade-through-black",
        transitionOutDuration: 0.5
      },
      {
        id: "black-blue-incoming",
        assetId: blueImage.id,
        start: 0.5,
        duration: 1.5,
        sourceStart: 0,
        track: 0,
        role: "visual",
        volume: 1,
        includeAudio: false,
        crossDissolveIn: 0.5,
        transitionInType: "fade-through-black"
      }
    ], "fade-through-black-output.mp4", "Fade-through-black", 20);

    const blackBefore = pixelAt(fadeThroughBlackPath, 0.55);
    const blackMiddle = pixelAt(fadeThroughBlackPath, 0.75);
    const blackAfter = pixelAt(fadeThroughBlackPath, 1.1);

    check(
      blackBefore.r > 100 && blackBefore.b < 80,
      `Outgoing red remains visible before the black midpoint (R ${blackBefore.r}, B ${blackBefore.b})`
    );
    check(
      blackMiddle.r < 35 && blackMiddle.b < 35,
      `Both clips reach black at the transition midpoint (R ${blackMiddle.r}, B ${blackMiddle.b})`
    );
    check(
      blackAfter.b > 120 && blackAfter.r < 80,
      `Incoming blue is visible after the black midpoint (R ${blackAfter.r}, B ${blackAfter.b})`
    );

    console.log("\\n[Transition] Testing all four directional wipes in real FFmpeg output");

    const wipeDirections = {
      left: {
        revealed: [12, 32],
        hidden: [52, 32]
      },
      right: {
        revealed: [52, 32],
        hidden: [12, 32]
      },
      up: {
        revealed: [32, 12],
        hidden: [32, 52]
      },
      down: {
        revealed: [32, 52],
        hidden: [32, 12]
      }
    };

    for (const [direction, samples] of Object.entries(wipeDirections)) {
      const wipePath = await exportTransitionFixture([
        {
          id: `wipe-${direction}-red-outgoing`,
          assetId: image.id,
          start: 0,
          duration: 1,
          sourceStart: 0,
          track: 0,
          role: "visual",
          volume: 1,
          includeAudio: false
        },
        {
          id: `wipe-${direction}-blue-incoming`,
          assetId: blueImage.id,
          start: 0.5,
          duration: 1.5,
          sourceStart: 0,
          track: 0,
          role: "visual",
          volume: 1,
          includeAudio: false,
          crossDissolveIn: 0.5,
          transitionInType: "wipe",
          transitionDirection: direction
        }
      ], `wipe-${direction}-output.mp4`, `Wipe ${direction}`);

      const revealedPixel = pixelAt(
        wipePath, 0.75, ...samples.revealed
      );
      const hiddenPixel = pixelAt(
        wipePath, 0.75, ...samples.hidden
      );

      check(
        revealedPixel.b > 100 && revealedPixel.r < 80,
        `Wipe ${direction} reveals the blue clip from its requested edge (R ${revealedPixel.r}, B ${revealedPixel.b})`
      );
      check(
        hiddenPixel.r > 100 && hiddenPixel.b < 80,
        `Wipe ${direction} preserves the outgoing red on the unrevealed side (R ${hiddenPixel.r}, B ${hiddenPixel.b})`
      );
    }

    console.log("\n[Render queue] Cancelling an active FFmpeg export");
    const cancelExportResponse = await fetch(`${baseUrl}/api/export`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        settings: {
          width: 640, height: 640, fps: 60,
          bitrate: 2, codec: "h264", hardware: false
        },
        clips: [{
          id: "cancel-queue-test",
          assetId: image.id,
          start: 0,
          duration: 20,
          sourceStart: 0,
          track: 0,
          role: "visual",
          volume: 1,
          includeAudio: false
        }]
      })
    });
    const cancelExportCreated = await cancelExportResponse.json();
    assert.equal(cancelExportResponse.status, 202);
    assert.ok(cancelExportCreated.id);
    check(true, "Long-running queue test export starts");

    const cancelResponse = await fetch(
      `${baseUrl}/api/jobs/${cancelExportCreated.id}/cancel`,
      { method: "POST" }
    );
    assert.equal(cancelResponse.status, 202);
    check(true, "Active FFmpeg export accepts cancellation");

    let cancelledJob;
    const cancelDeadline = Date.now() + 10000;
    while (Date.now() < cancelDeadline) {
      const response = await fetch(
        `${baseUrl}/api/jobs/${cancelExportCreated.id}`
      );
      assert.equal(response.status, 200);
      cancelledJob = await response.json();
      if (cancelledJob.status === "cancelled") break;
      await wait(100);
    }
    assert.equal(cancelledJob?.status, "cancelled");
    check(true, "Cancelled export reaches its terminal cancelled state");

    const cancelledDownload = await fetch(
      `${baseUrl}/api/exports/${cancelExportCreated.id}`
    );
    assert.equal(cancelledDownload.status, 404);
    check(true, "Cancelled partial export cannot be downloaded");

    console.log("\nAll nested FFmpeg export tests passed.");
  } finally {
    await stopServer(server);

    if (tempRoot) {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }

    if (server && serverLog && server.exitCode !== null && server.exitCode !== 0) {
      console.log("\nVideo service log:\n" + serverLog.slice(-7000));
    }

    console.log("Temporary test media and isolated storage cleaned up.");
  }
}

main().catch(error => {
  console.error("\nNESTED VIDEO EXPORT TEST FAILED");
  console.error(error);
  process.exitCode = 1;
});
