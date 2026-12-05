import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { zipSync } from "fflate";
import { spawn, spawnSync } from "node:child_process";
import { pipeline } from "node:stream/promises";

const PORT = Number(process.env.KATZ_API_PORT || 4318);
const FFMPEG = process.env.KATZ_FFMPEG_PATH || "ffmpeg";
const FFPROBE = process.env.KATZ_FFPROBE_PATH || "ffprobe";
const WEB_ROOT = process.env.KATZ_WEB_ROOT
  ? path.resolve(process.env.KATZ_WEB_ROOT)
  : null;
const ROOT = path.join(os.homedir(), ".katz-studio", "video-studio");
const MEDIA = path.join(ROOT, "media");
const EXPORTS = path.join(ROOT, "exports");
const INDEX = path.join(ROOT, "media.json");
const PROJECTS = path.join(ROOT, "projects");
const PROJECT_BACKUPS = path.join(PROJECTS, "backups");
const AUTOSAVE = path.join(PROJECTS, "autosave.json");

fs.mkdirSync(MEDIA, { recursive: true });
fs.mkdirSync(EXPORTS, { recursive: true });
fs.mkdirSync(PROJECTS, { recursive: true });
fs.mkdirSync(PROJECT_BACKUPS, { recursive: true });

const jobs = new Map();
const animationExportJobs = new Map();
let assets = [];

try {
  assets = JSON.parse(fs.readFileSync(INDEX, "utf8"));
} catch {
  assets = [];
}

const saveAssets = () => {
  const tmp = INDEX + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(assets, null, 2));
  fs.renameSync(tmp, INDEX);
};


const validProjectId = id =>
  typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id);

const validateProjectDocument = document => {
  if (
    !document ||
    document.schemaVersion !== 1 ||
    typeof document.id !== "string" ||
    typeof document.name !== "string" ||
    !Array.isArray(document.clips) ||
    !Array.isArray(document.tracks) ||
    !document.settings ||
    typeof document.settings !== "object"
  ) {
    throw new Error("Invalid or unsupported KatZ Studio project document.");
  }
};

const writeProjectFile = (file, document, makeBackup = false) => {
  validateProjectDocument(document);

  let previous = null;
  if (fs.existsSync(file)) {
    try {
      previous = JSON.parse(fs.readFileSync(file, "utf8"));
    } catch {
      previous = null;
    }
  }

  if (makeBackup && previous) {
    const id = path.basename(file, ".json");
    const backupName = `${id}-${Date.now()}.json`;
    fs.copyFileSync(file, path.join(PROJECT_BACKUPS, backupName));

    const oldBackups = fs.readdirSync(PROJECT_BACKUPS)
      .filter(name => name.startsWith(`${id}-`) && name.endsWith(".json"))
      .sort();

    for (const old of oldBackups.slice(0, Math.max(0, oldBackups.length - 15))) {
      fs.unlinkSync(path.join(PROJECT_BACKUPS, old));
    }
  }

  const now = new Date().toISOString();
  const saved = {
    ...document,
    createdAt: previous?.createdAt || document.createdAt || now,
    updatedAt: now
  };

  const temporary = `${file}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(saved, null, 2));
  fs.renameSync(temporary, file);
  return saved;
};

const projectSummary = document => ({
  id: document.id,
  name: document.name,
  updatedAt: document.updatedAt || document.createdAt || "",
  clipCount: Array.isArray(document.clips) ? document.clips.length : 0
});

const send = (res, code, data) => {
  res.writeHead(code, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": res.getHeader("Access-Control-Allow-Origin") || "http://localhost:5173",
    "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,X-File-Name,X-File-Type,X-Asset-Kind,X-Asset-Name,X-Asset-Size,X-Asset-Duration,X-Asset-Width,X-Asset-Height,X-Asset-Sha256",
  });
  res.end(JSON.stringify(data));
};

const safeNumber = (n, fallback = 0) => {
  const value = Number(n);
  return Number.isFinite(value) ? value : fallback;
};

const encoderTest = (encoder) => {
  const result = spawnSync(FFMPEG, [
    "-hide_banner", "-loglevel", "error",
    "-f", "lavfi", "-i", "color=c=black:s=256x256:r=30:d=1",
    "-frames:v", "1", "-c:v", encoder, "-f", "null", "-"
  ], { encoding: "utf8", timeout: 12000 });
  return result.status === 0;
};

const hardware = {
  h264: encoderTest("h264_nvenc"),
  hevc: encoderTest("hevc_nvenc"),
};

const parseRate = value => {
  const parts = String(value || "").split("/").map(Number);
  const numerator = parts[0];
  const denominator = parts.length > 1 ? parts[1] : 1;
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return 0;
  return numerator / denominator;
};

const probe = (file) => {
  const result = spawnSync(FFPROBE, [
    "-v", "error",
    "-show_entries",
    "format=duration,bit_rate:stream=codec_type,codec_name,width,height,avg_frame_rate,r_frame_rate,bit_rate,sample_rate,channels,channel_layout",
    "-of", "json", file
  ], { encoding: "utf8", timeout: 15000 });

  if (result.status !== 0) return {};
  try {
    const data = JSON.parse(result.stdout);
    const streams = data.streams || [];
    const video = streams.find(s => s.codec_type === "video");
    const audio = streams.find(s => s.codec_type === "audio");

    return {
      duration: safeNumber(data.format?.duration),
      width: video?.width || 0,
      height: video?.height || 0,
      hasAudio: Boolean(audio),
      videoCodec: video?.codec_name || "",
      videoBitrate: safeNumber(video?.bit_rate),
      sourceFps: parseRate(video?.avg_frame_rate) || parseRate(video?.r_frame_rate),
      audioCodec: audio?.codec_name || "",
      audioBitrate: safeNumber(audio?.bit_rate),
      audioSampleRate: safeNumber(audio?.sample_rate),
      audioChannels: safeNumber(audio?.channels),
      audioChannelLayout: audio?.channel_layout || "",
      formatBitrate: safeNumber(data.format?.bit_rate),
    };
  } catch {
    return {};
  }
};

const mimeFor = (file) => {
  const ext = path.extname(file).toLowerCase();
  const map = {
    ".mp4": "video/mp4", ".mov": "video/quicktime",
    ".mkv": "video/x-matroska", ".webm": "video/webm",
    ".avi": "video/x-msvideo", ".mp3": "audio/mpeg",
    ".wav": "audio/wav", ".flac": "audio/flac",
    ".m4a": "audio/mp4", ".aac": "audio/aac",
    ".ogg": "audio/ogg", ".opus": "audio/opus",
    ".png": "image/png", ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg", ".webp": "image/webp",
    ".gif": "image/gif", ".bmp": "image/bmp",
  };
  return map[ext] || "application/octet-stream";
};

const hashFile = file => new Promise((resolve, reject) => {
  const hash = crypto.createHash("sha256");
  const stream = fs.createReadStream(file);
  stream.on("data", chunk => hash.update(chunk));
  stream.on("error", reject);
  stream.on("end", () => resolve(hash.digest("hex")));
});


const parseBody = (req) => new Promise((resolve, reject) => {
  let body = "";
  req.on("data", chunk => {
    body += chunk;
    if (Buffer.byteLength(body, 'utf8') > 20 * 1024 * 1024) {
      reject(new Error("Request too large"));
      req.destroy();
    }
  });
  req.on("end", () => {
    try { resolve(JSON.parse(body)); }
    catch { reject(new Error("Invalid JSON")); }
  });
  req.on("error", reject);
});

function startExport(request) {
  const settings = request.settings || {};
  const width = Math.round(safeNumber(settings.width, 1920));
  const height = Math.round(safeNumber(settings.height, 1080));
  const fps = safeNumber(settings.fps, 30);
  const bitrate = safeNumber(settings.bitrate, 12);

  if (
    width < 16 || height < 16 ||
    width > 7680 || height > 7680 ||
    width * height > 7680 * 4320 ||
    fps < 1 || fps > 60 ||
    bitrate < 1 || bitrate > 300
  ) {
    throw new Error("Export settings are outside supported limits.");
  }

  if (!Array.isArray(request.clips) || request.clips.length === 0) {
    throw new Error("Add at least one clip to the timeline.");
  }

  const clips = request.clips.map(clip => {
    const asset = assets.find(item => item.id === clip.assetId);
    if (!asset) throw new Error("A timeline asset is missing.");
    const start = Math.max(0, safeNumber(clip.start));
    const duration = Math.max(0.05, safeNumber(clip.duration, 5));
    const sourceStart = Math.max(0, safeNumber(clip.sourceStart));
    if (start + duration > 14400) throw new Error("Maximum timeline duration is four hours.");
    const keyframes = (Array.isArray(clip.keyframes) ? clip.keyframes : [])
      .map(frame => ({
        time: Math.max(0, Math.min(duration, safeNumber(frame?.time))),
        x: Math.max(-100, Math.min(100, safeNumber(frame?.x))),
        y: Math.max(-100, Math.min(100, safeNumber(frame?.y))),
        scale: Math.max(0.1, Math.min(3, safeNumber(frame?.scale, 1))),
        opacity: Math.max(0, Math.min(1, safeNumber(frame?.opacity, 1))),
        volume: Math.max(0, Math.min(3, safeNumber(frame?.volume, 1))),
      }))
      .sort((a, b) => a.time - b.time);

    return {
      ...clip, asset, start, duration, sourceStart,
      volume: Math.max(0, Math.min(3, safeNumber(clip.volume, 1))),
      keyframes,
    };
  });

  const duration = Math.max(...clips.map(c => c.start + c.duration));
  const id = crypto.randomUUID();
  const output = path.join(EXPORTS, `${id}.mp4`);
  const fpsArg = String(fps);
  const fmt = n => Number(n).toFixed(4).replace(/\.?0+$/, "") || "0";


  function keyframeExpression(clip, property, fallback, localClock = false, timeVariable = "t") {
    const frames = (clip.keyframes || []).slice().sort((a, b) => a.time - b.time);
    if (!frames.length) return fmt(fallback);

    const clock = localClock ? timeVariable : `(${timeVariable}-${fmt(clip.start)})`;
    let expression = fmt(frames[frames.length - 1][property]);

    for (let i = frames.length - 2; i >= 0; i--) {
      const a = frames[i];
      const b = frames[i + 1];
      const span = Math.max(0.0001, b.time - a.time);
      const from = fmt(a[property]);
      const to = fmt(b[property]);
      const interpolated =
        `(${from}+(${to}-${from})*(${clock}-${fmt(a.time)})/${fmt(span)})`;
      expression = `if(lt(${clock},${fmt(b.time)}),${interpolated},${expression})`;
    }

    return `if(lt(${clock},${fmt(frames[0].time)}),${fmt(frames[0][property])},${expression})`;
  }

  const args = [
    "-hide_banner", "-y", "-progress", "pipe:1", "-nostats",
    "-f", "lavfi", "-i",
    `color=c=black:s=${width}x${height}:r=${fpsArg}:d=${fmt(duration)}`
  ];

  const inputs = [];
  for (const clip of clips) {
    const filename = path.join(MEDIA, clip.asset.file);
    if (clip.asset.kind === "image") {
      args.push("-loop", "1", "-framerate", fpsArg,
        "-t", fmt(clip.duration), "-i", filename);
    } else {
      args.push("-i", filename);
    }
    inputs.push(clip);
  }

  const filters = [`[0:v]format=rgba[base0]`];
  let previous = "base0";
  let visualCount = 0;

  const visualInputs = inputs
    .map((clip, index) => ({ clip, inputIndex: index + 1 }))
    .filter(({ clip }) =>
      clip.role !== "audio" &&
      (clip.asset.kind === "video" || clip.asset.kind === "image")
    )
    .sort((a, b) =>
      safeNumber(a.clip.track) - safeNumber(b.clip.track) ||
      a.clip.start - b.clip.start
    );

  visualInputs.forEach(({ clip, inputIndex }) => {

    const v = `visual${visualCount}`;
    const next = `base${visualCount + 1}`;
    const end = clip.start + clip.duration;

    const trim = clip.asset.kind === "video"
      ? `trim=start=${fmt(clip.sourceStart)}:duration=${fmt(clip.duration)},`
      : `trim=duration=${fmt(clip.duration)},`;

    const scaleExpr = keyframeExpression(clip, "scale", 1);
    const xExpr = keyframeExpression(clip, "x", 0);
    const yExpr = keyframeExpression(clip, "y", 0);
    const opacityExpr = keyframeExpression(clip, "opacity", 1, false, "T");

    filters.push(
      `[${inputIndex}:v]${trim}` +
      `setpts=PTS-STARTPTS+${fmt(clip.start)}/TB,` +
      `scale=${width}:${height}:force_original_aspect_ratio=decrease,` +
      `setsar=1,fps=${fpsArg},format=rgba,` +
      `scale=w='max(2,trunc(iw*(${scaleExpr})/2)*2)':` +
      `h='max(2,trunc(ih*(${scaleExpr})/2)*2)':eval=frame,` +
      `geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':a='alpha(X,Y)*(${opacityExpr})'[${v}]`
    );

    filters.push(
      `[${previous}][${v}]overlay=` +
      `x='(W-w)/2+(${xExpr})*W/100':` +
      `y='(H-h)/2+(${yExpr})*H/100':` +
      `eof_action=pass:shortest=0:` +
      `enable='between(t,${fmt(clip.start)},${fmt(end)})'[${next}]`
    );

    previous = next;
    visualCount++;
  });

  filters.push(`[${previous}]format=yuv420p[vout]`);

  // Automatically preserve one untouched AAC source stream.
  const audioCandidates = inputs.filter(clip => {
    const isAudio = clip.asset.kind === "audio";
    const videoHasAudio = clip.asset.kind === "video" && clip.asset.hasAudio;
    return (isAudio || videoHasAudio) && clip.includeAudio !== false;
  });

  let directAudioInputIndex = null;
  let audioMode = "none";

  if (audioCandidates.length === 1) {
    const clip = audioCandidates[0];
    const sourceDuration = safeNumber(clip.asset.duration);
    const isFullSource =
      clip.sourceStart <= 0.001 &&
      sourceDuration > 0 &&
      Math.abs(clip.duration - sourceDuration) <= 0.15;

    const volumeUnchanged =
      Math.abs(safeNumber(clip.volume, 1) - 1) < 0.0001 &&
      (clip.keyframes || []).every(frame =>
        Math.abs(safeNumber(frame.volume, 1) - 1) < 0.0001
      );

    if (isFullSource && volumeUnchanged) {
      const filename = path.join(MEDIA, clip.asset.file);

      const codecProbe = spawnSync(FFPROBE, [
        "-v", "error",
        "-select_streams", "a:0",
        "-show_entries", "stream=codec_name",
        "-of", "default=noprint_wrappers=1:nokey=1",
        filename
      ], { encoding: "utf8", timeout: 15000 });

      const sourceAudioCodec = codecProbe.status === 0
        ? codecProbe.stdout.trim().split(/\r?\n/)[0]
        : "";

      // AAC is compatible with the MP4 output container.
      if (sourceAudioCodec === "aac") {
        // A separate input allows the picture stream to remain untouched
        // by audio seeking, offsets, volume filters and resampling.
        if (clip.start > 0.001) {
          args.push("-itsoffset", fmt(clip.start));
        }

        args.push("-i", filename);
        directAudioInputIndex = inputs.length + 1;
        audioMode = "copy";
      }
    }
  }

  const audioLabels = [];

  // Use the processed audio route only when direct copying is not safe.
  if (directAudioInputIndex === null) {
    inputs.forEach((clip, index) => {
      const isAudio = clip.asset.kind === "audio";
      const videoHasAudio = clip.asset.kind === "video" && clip.asset.hasAudio;
      if (!isAudio && !videoHasAudio) return;
      if (clip.includeAudio === false) return;

      const inputIndex = index + 1;
      const label = `audio${audioLabels.length}`;
      const delay = Math.round(clip.start * 1000);
      const volumeExpr = keyframeExpression(clip, "volume", clip.volume, true);

      filters.push(
        `[${inputIndex}:a]atrim=start=${fmt(clip.sourceStart)}:` +
        `duration=${fmt(clip.duration)},asetpts=PTS-STARTPTS,` +
        `volume='${volumeExpr}':eval=frame,` +
        `adelay=${delay}|${delay}[${label}]`
      );

      audioLabels.push(label);
    });

    if (audioLabels.length === 1) {
      filters.push(
        `[${audioLabels[0]}]aresample=48000:async=0,` +
        `apad,atrim=duration=${fmt(duration)},` +
        `asetpts=PTS-STARTPTS[aout]`
      );
    } else if (audioLabels.length > 1) {
      filters.push(
        audioLabels.map(label => `[${label}]`).join("") +
        `amix=inputs=${audioLabels.length}:duration=longest:` +
        `normalize=1:dropout_transition=0,` +
        `aresample=48000:async=0,` +
        `apad,atrim=duration=${fmt(duration)},` +
        `asetpts=PTS-STARTPTS[aout]`
      );
    }

    audioMode = audioLabels.length ? "aac" : "none";
  }

  args.push("-filter_complex", filters.join(";"), "-map", "[vout]");

  if (directAudioInputIndex !== null) {
    args.push("-map", `${directAudioInputIndex}:a:0`);
  } else if (audioLabels.length) {
    args.push("-map", "[aout]");
  }

  const codec = settings.codec === "hevc" ? "hevc" : "h264";
  const useHardware = settings.hardware !== false &&
    hardware[codec] === true;
  const encoder = codec === "hevc"
    ? (useHardware ? "hevc_nvenc" : "libx265")
    : (useHardware ? "h264_nvenc" : "libx264");

  args.push("-c:v", encoder);

  if (encoder.endsWith("_nvenc")) {
    args.push("-preset", "slow", "-b:v", `${bitrate}M`);
    args.push("-maxrate", `${Math.round(bitrate * 1.15)}M`);
    args.push("-bufsize", `${Math.round(bitrate * 2)}M`);
  } else if (encoder === "libx265") {
    args.push("-preset", "ultrafast", "-b:v", `${bitrate}M`);
    args.push("-x265-params", "log-level=error");
  } else {
    args.push("-preset", "veryfast", "-b:v", `${bitrate}M`);
  }

  args.push(
    "-pix_fmt", "yuv420p",
    "-color_primaries", "bt709",
    "-color_trc", "bt709",
    "-colorspace", "bt709",
  );

  if (directAudioInputIndex !== null) {
    args.push("-c:a", "copy");
  } else if (audioLabels.length) {
    args.push("-c:a", "aac", "-b:a", "320k", "-ar", "48000");
  }

  args.push("-t", fmt(duration), "-movflags", "+faststart", output);

  const job = {
    id, status: "running", progress: 0,
    duration, output: `${id}.mp4`, encoder,
    hardware: useHardware, error: "",
    audioMode,
  };
  jobs.set(id, job);

  const child = spawn(FFMPEG, args);
  let stderr = "";
  let progressBuffer = "";

  child.stdout.on("data", chunk => {
    progressBuffer += chunk.toString();
    const lines = progressBuffer.split(/\r?\n/);
    progressBuffer = lines.pop() || "";
    for (const line of lines) {
      if (!line.startsWith("out_time=")) continue;
      const match = line.slice(9).match(/(\d+):(\d+):([\d.]+)/);
      if (match) {
        const seconds = Number(match[1]) * 3600 +
          Number(match[2]) * 60 + Number(match[3]);
        job.progress = Math.min(99, Math.round(seconds / duration * 100));
      }
    }
  });

  child.stderr.on("data", chunk => {
    stderr += chunk.toString();
    if (stderr.length > 12000) stderr = stderr.slice(-12000);
  });

  child.on("error", error => {
    job.status = "failed";
    job.error = error.message;
  });

  child.on("close", code => {
    if (code === 0 && fs.existsSync(output)) {
      job.status = "completed";
      job.progress = 100;
    } else {
      job.status = "failed";
      job.error = stderr.slice(-5000) || `FFmpeg exited with code ${code}`;
    }
  });

  return job;
}


const ANIMATION_EXPORT_FORMATS = {
  webp: {
    extension: "webp",
    mime: "image/webp",
    filename: "KatZ-Studio-Animation.webp"
  },
  apng: {
    extension: "apng",
    mime: "image/apng",
    filename: "KatZ-Studio-Animation.apng"
  },
  mp4: {
    extension: "mp4",
    mime: "video/mp4",
    filename: "KatZ-Studio-Animation.mp4"
  },
  "png-sequence": {
    extension: "zip",
    mime: "application/zip",
    filename: "KatZ-Studio-PNG-Frames.zip"
  }
};

function removeAnimationTemp(job) {
  if (job?.tempDir) {
    fs.rmSync(job.tempDir, { recursive: true, force: true });
    job.tempDir = null;
  }
}

function failAnimationExport(job, message) {
  if (job.cancelled) return;
  job.status = "failed";
  job.error = String(message || "Animation export failed.");
  job.child = null;
  removeAnimationTemp(job);

  const output = path.join(EXPORTS, job.output);
  try {
    fs.rmSync(output, { force: true });
  } catch {}
}

function startAnimationEncoding(job) {
  const output = path.join(EXPORTS, job.output);

  if (job.format === "png-sequence") {
    try {
      const entries = {};

      for (let index = 0; index < job.frameCount; index++) {
        const number = String(index + 1).padStart(6, "0");
        const filename = `frames/frame-${number}.png`;
        const input = path.join(
          job.tempDir,
          `frame-${String(index).padStart(6, "0")}.png`
        );

        entries[filename] = new Uint8Array(fs.readFileSync(input));
      }

      const archive = zipSync(entries, { level: 6 });
      fs.writeFileSync(output, archive);
      job.status = "completed";
      job.progress = 100;
      removeAnimationTemp(job);
    } catch (error) {
      failAnimationExport(job, error instanceof Error ? error.message : error);
    }

    return;
  }

  const encoderByFormat = {
    webp: "libwebp_anim",
    apng: "apng",
    mp4: "libx264"
  };
  const requiredEncoder = encoderByFormat[job.format];
  const encoderProbe = spawnSync(
    FFMPEG,
    ["-hide_banner", "-encoders"],
    { encoding: "utf8", timeout: 15000 }
  );
  const encoderList = `${encoderProbe.stdout || ""}\n${encoderProbe.stderr || ""}`;

  if (encoderProbe.error || !encoderList.includes(requiredEncoder)) {
    failAnimationExport(
      job,
      `This FFmpeg build does not include the ${requiredEncoder} encoder.`
    );
    return;
  }

  const framePattern = path.join(job.tempDir, "frame-%06d.png");
  const args = [
    "-hide_banner",
    "-y",
    "-progress", "pipe:1",
    "-nostats",
    "-framerate", String(job.fps),
    "-start_number", "0",
    "-i", framePattern,
    "-frames:v", String(job.frameCount),
    "-an"
  ];

  if (job.format === "webp") {
    args.push(
      "-c:v", "libwebp_anim",
      "-lossless", "1",
      "-quality", "90",
      "-loop", "0"
    );
  } else if (job.format === "apng") {
    args.push(
      "-c:v", "apng",
      "-plays", "0",
      "-f", "apng"
    );
  } else {
    args.push(
      "-c:v", "libx264",
      "-preset", "medium",
      "-crf", "18",
      "-pix_fmt", "yuv420p",
      "-r", String(job.fps),
      "-t", String(job.duration),
      "-movflags", "+faststart"
    );
  }

  args.push(output);

  let stderr = "";
  let progressBuffer = "";
  let settled = false;

  const child = spawn(FFMPEG, args, {
    stdio: ["ignore", "pipe", "pipe"]
  });
  job.child = child;

  child.stdout.on("data", chunk => {
    progressBuffer += chunk.toString();
    const lines = progressBuffer.split(/\r?\n/);
    progressBuffer = lines.pop() || "";

    for (const line of lines) {
      if (!line.startsWith("out_time=")) continue;

      const match = line.slice(9).match(/(\d+):(\d+):([\d.]+)/);
      if (!match) continue;

      const seconds =
        Number(match[1]) * 3600 +
        Number(match[2]) * 60 +
        Number(match[3]);

      job.progress = Math.min(
        99,
        Math.round(seconds / Math.max(0.01, job.duration) * 100)
      );
    }
  });

  child.stderr.on("data", chunk => {
    stderr += chunk.toString();
    if (stderr.length > 12000) stderr = stderr.slice(-12000);
  });

  child.on("error", error => {
    if (settled || job.cancelled) return;
    settled = true;
    failAnimationExport(job, error.message);
  });

  child.on("close", code => {
    if (settled || job.cancelled) return;
    settled = true;
    job.child = null;

    if (code === 0 && fs.existsSync(output) && fs.statSync(output).size > 0) {
      job.status = "completed";
      job.progress = 100;
      removeAnimationTemp(job);
    } else {
      failAnimationExport(
        job,
        stderr.slice(-5000) || `FFmpeg exited with code ${code}.`
      );
    }
  });
}

function allowedLocalOrigin(origin) {
  if (!origin) return null;
  try {
    const url = new URL(origin);
    if (url.protocol !== "http:" || url.port !== String(process.env.KATZ_WEB_PORT || "5173")) return null;
    const host = url.hostname;
    const isLocal =
      host === "localhost" ||
      host.endsWith(".localhost") ||
      host === "127.0.0.1" ||
      host === "::1" ||
      (() => {
        const parts = host.split(".").map(Number);
        if (parts.length !== 4 || parts.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return false;
        return parts[0] === 10 ||
          parts[0] === 192 && parts[1] === 168 ||
          parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31;
      })();
    return isLocal ? origin : null;
  } catch {
    return null;
  }
}


const WEB_MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".wasm": "application/wasm",
  ".txt": "text/plain; charset=utf-8"
};

function serveDesktopWeb(req, res, url) {
  if (
    !WEB_ROOT ||
    (req.method !== "GET" && req.method !== "HEAD") ||
    url.pathname.startsWith("/api/")
  ) {
    return false;
  }

  let decodedPath;
  try {
    decodedPath = decodeURIComponent(url.pathname);
  } catch {
    send(res, 400, { error: "Invalid URL path." });
    return true;
  }

  const root = path.resolve(WEB_ROOT);
  const candidate = path.resolve(root, `.${decodedPath}`);
  const rootPrefix = root.endsWith(path.sep) ? root : `${root}${path.sep}`;

  if (candidate !== root && !candidate.startsWith(rootPrefix)) {
    send(res, 404, { error: "File not found." });
    return true;
  }

  let file = candidate;
  let stat;

  try {
    stat = fs.statSync(file);
    if (stat.isDirectory()) {
      file = path.join(file, "index.html");
      stat = fs.statSync(file);
    }
  } catch {
    file = path.join(root, "index.html");
    try {
      stat = fs.statSync(file);
    } catch {
      send(res, 404, { error: "Desktop interface is not built." });
      return true;
    }
  }

  if (!stat.isFile()) {
    send(res, 404, { error: "File not found." });
    return true;
  }

  const isIndex = path.basename(file) === "index.html";
  res.writeHead(200, {
    "Content-Type": WEB_MIME_TYPES[path.extname(file).toLowerCase()] ||
      "application/octet-stream",
    "Content-Length": stat.size,
    "Cache-Control": isIndex ? "no-cache" : "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff"
  });

  if (req.method === "HEAD") {
    res.end();
  } else {
    fs.createReadStream(file).pipe(res);
  }

  return true;
}

const server = http.createServer(async (req, res) => {
  const localOrigin = allowedLocalOrigin(req.headers.origin);
  if (localOrigin) {
    res.setHeader("Access-Control-Allow-Origin", localOrigin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Headers", "Content-Type,X-File-Name,X-File-Type,X-Asset-Kind,X-Asset-Name,X-Asset-Size,X-Asset-Duration,X-Asset-Width,X-Asset-Height,X-Asset-Sha256");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    return res.end();
  }

  const url = new URL(req.url, `http://${req.headers.host}`);
  const parts = url.pathname.split("/").filter(Boolean);

  try {
    if (req.method === "GET" && url.pathname === "/api/health") {
      return send(res, 200, {
        ok: true, ffmpeg: true, hardware,
        ffmpegVersion: spawnSync(FFMPEG, ["-version"], { encoding: "utf8" }).stdout.split("\n")[0],
      });
    }

    if (req.method === "GET" && url.pathname === "/api/media") {
      let metadataChanged = false;

      for (const asset of assets) {
        if (asset?.kind !== "video" || asset.sourceMetadataVersion === 1) continue;

        const info = probe(path.join(MEDIA, asset.file || ""));
        Object.assign(asset, info, { sourceMetadataVersion: 1 });
        metadataChanged = true;
      }

      let fingerprintChanged = false;

      for (const asset of assets) {
        if (
          asset?.file &&
          !asset.sha256 &&
          fs.existsSync(path.join(MEDIA, asset.file))
        ) {
          asset.sha256 = await hashFile(path.join(MEDIA, asset.file));
          fingerprintChanged = true;
        }
      }

      if (metadataChanged || fingerprintChanged) saveAssets();

      const availableAssets = assets.map(asset => ({
        ...asset,
        available: Boolean(
          asset.file && fs.existsSync(path.join(MEDIA, asset.file))
        )
      }));

      return send(res, 200, availableAssets);
    }

    if (req.method === "POST" && url.pathname === "/api/media") {
      const originalName = decodeURIComponent(url.searchParams.get("name") || "media-file");
      const safeName = path.basename(originalName).replace(/[^\w.-]+/g, "_").slice(0, 120);
      const id = crypto.randomUUID();
      const extension = path.extname(safeName).slice(0, 12);
      const filename = id + extension;
      const destination = path.join(MEDIA, filename);

      await pipeline(req, fs.createWriteStream(destination));

      const info = probe(destination);
      const mime = req.headers["x-file-type"] || mimeFor(safeName);
      const kind = mime.startsWith("video/") ? "video"
        : mime.startsWith("audio/") ? "audio"
        : mime.startsWith("image/") ? "image" : "unknown";

      if (kind === "unknown") {
        fs.unlinkSync(destination);
        return send(res, 415, { error: "Unsupported file type." });
      }

      const sha256 = await hashFile(destination);

      const asset = {
        id, file: filename, name: safeName, mime, kind,
        ...info,
        sha256,
        sourceMetadataVersion: 1,
        size: fs.statSync(destination).size,
        duration: kind === "image" ? 5 : info.duration || 0,
        width: info.width || 0, height: info.height || 0,
        hasAudio: info.hasAudio || false,
        url: `/api/media/${id}`,
      };

      assets.push(asset);
      saveAssets();
      return send(res, 201, asset);
    }

    if (
      req.method === "PUT" &&
      parts[0] === "api" &&
      parts[1] === "media" &&
      parts[2] &&
      parts.length === 3
    ) {
      const id = parts[2];
      if (!validProjectId(id)) {
        return send(res, 400, { error: "Invalid media ID." });
      }

      const existingIndex = assets.findIndex(item => item.id === id);
      const existing = existingIndex >= 0 ? assets[existingIndex] : null;

      const candidateName = path.basename(url.searchParams.get("name") || "");
      const expectedOriginalName = req.headers["x-asset-name"] || existing?.name || "";
      const suppliedName = req.headers["x-asset-name"] || existing?.name || url.searchParams.get("name") || "relinked-media";
      const safeName = path.basename(suppliedName)
        .replace(/[^\w.-]+/g, "_")
        .slice(0, 120) || "relinked-media";

      const suppliedMime = String(req.headers["x-file-type"] || "");
      const mime = /^(video|audio|image)\//i.test(suppliedMime)
        ? suppliedMime
        : mimeFor(safeName);

      const kind = mime.startsWith("video/") ? "video"
        : mime.startsWith("audio/") ? "audio"
        : mime.startsWith("image/") ? "image" : "unknown";

      if (kind === "unknown") {
        return send(res, 415, { error: "Unsupported replacement media type." });
      }

      const expectedKind = existing?.kind || req.headers["x-asset-kind"];
      if (expectedKind && expectedKind !== kind) {
        return send(res, 415, {
          error: `This project reference expects ${expectedKind} media, not ${kind}.`
        });
      }

      const extensionByMime = {
        "video/mp4": ".mp4",
        "video/quicktime": ".mov",
        "video/x-matroska": ".mkv",
        "video/webm": ".webm",
        "video/x-msvideo": ".avi",
        "audio/mpeg": ".mp3",
        "audio/wav": ".wav",
        "audio/flac": ".flac",
        "audio/mp4": ".m4a",
        "audio/aac": ".aac",
        "audio/ogg": ".ogg",
        "audio/opus": ".opus",
        "image/png": ".png",
        "image/jpeg": ".jpg",
        "image/webp": ".webp",
        "image/gif": ".gif",
        "image/bmp": ".bmp"
      };

      const extension = path.extname(safeName).slice(0, 12) ||
        extensionByMime[mime] || ".media";

      const temporary = path.join(MEDIA, `.${crypto.randomUUID()}.relink.tmp`);
      let destination = "";

      try {
        await pipeline(req, fs.createWriteStream(temporary, { flags: "wx" }));

        const stat = fs.statSync(temporary);
        if (!stat.size) {
          fs.unlinkSync(temporary);
          return send(res, 400, { error: "The replacement file is empty." });
        }

        const info = probe(temporary);

        const rejectCandidate = message => {
          if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
          return send(res, 409, { error: message });
        };

        // Prefer saved project identity over possibly stale registry metadata.
        const expectedSize = Number(
          req.headers["x-asset-size"] || existing?.size || 0
        );
        const expectedDuration = Number(
          req.headers["x-asset-duration"] || existing?.duration || 0
        );
        const expectedWidth = Number(
          req.headers["x-asset-width"] || existing?.width || 0
        );
        const expectedHeight = Number(
          req.headers["x-asset-height"] || existing?.height || 0
        );
        const expectedSha256 =
          req.headers["x-asset-sha256"] || existing?.sha256 || "";

        if (
          !expectedSha256 &&
          expectedOriginalName &&
          candidateName.toLowerCase() !== expectedOriginalName.toLowerCase()
        ) {
          return rejectCandidate(
            `No fingerprint is saved for this older item. Select the original filename: ${expectedOriginalName}`
          );
        }

        if (expectedSize > 0 && stat.size !== expectedSize) {
          return rejectCandidate(
            "This is not the original media file: its file size does not match."
          );
        }

        if (expectedWidth > 0 && info.width !== expectedWidth) {
          return rejectCandidate(
            "This video has a different width from the missing media."
          );
        }

        if (expectedHeight > 0 && info.height !== expectedHeight) {
          return rejectCandidate(
            "This video has a different height from the missing media."
          );
        }

        if (
          kind !== "image" &&
          expectedDuration > 0 &&
          info.duration > 0 &&
          Math.abs(info.duration - expectedDuration) >
            Math.max(0.15, expectedDuration * 0.001)
        ) {
          return rejectCandidate(
            "This file has a different duration from the missing media."
          );
        }

        const sha256 = await hashFile(temporary);

        if (
          expectedSha256 &&
          sha256.toLowerCase() !== expectedSha256.toLowerCase()
        ) {
          return rejectCandidate(
            "This is not the original media file: its SHA-256 fingerprint does not match."
          );
        }

        const filename = `${crypto.randomUUID()}${extension}`;
        destination = path.join(MEDIA, filename);
        fs.renameSync(temporary, destination);

        const previousFile = existing?.file;
        const nextAsset = {
          ...(existing || {}),
          id,
          file: filename,
          name: safeName,
          mime,
          kind,
          ...info,
          sha256,
          sourceMetadataVersion: 1,
          size: stat.size,
          duration: kind === "image" ? 5 : info.duration || existing?.duration || 0,
          width: info.width || 0,
          height: info.height || 0,
          hasAudio: Boolean(info.hasAudio),
          url: `/api/media/${id}`,
          available: true
        };

        if (existingIndex >= 0) {
          assets[existingIndex] = nextAsset;
        } else {
          assets.push(nextAsset);
        }

        try {
          saveAssets();
        } catch (error) {
          if (existingIndex >= 0) {
            assets[existingIndex] = existing;
          } else {
            assets = assets.filter(item => item.id !== id);
          }
          throw error;
        }

        if (
          previousFile &&
          previousFile !== filename &&
          path.basename(previousFile) === previousFile &&
          !assets.some(item => item.file === previousFile)
        ) {
          const oldPath = path.join(MEDIA, previousFile);
          if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
        }

        return send(res, 200, nextAsset);
      } catch (error) {
        if (fs.existsSync(temporary)) fs.unlinkSync(temporary);
        if (destination && fs.existsSync(destination)) {
          const registered = assets.some(item => item.file === path.basename(destination));
          if (!registered) fs.unlinkSync(destination);
        }
        throw error;
      }
    }

    if (req.method === "GET" && url.pathname === "/api/projects") {
      const projects = [];

      for (const entry of fs.readdirSync(PROJECTS, { withFileTypes: true })) {
        if (!entry.isFile() || !entry.name.endsWith(".json") || entry.name === "autosave.json") {
          continue;
        }

        try {
          const document = JSON.parse(
            fs.readFileSync(path.join(PROJECTS, entry.name), "utf8")
          );
          projects.push(projectSummary(document));
        } catch {
          // Leave invalid project files untouched for possible recovery.
        }
      }

      projects.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
      return send(res, 200, { projects });
    }

    if (req.method === "GET" && url.pathname === "/api/projects/autosave") {
      if (!fs.existsSync(AUTOSAVE)) {
        return send(res, 404, { error: "No autosave is available." });
      }

      const document = JSON.parse(fs.readFileSync(AUTOSAVE, "utf8"));
      validateProjectDocument(document);
      return send(res, 200, document);
    }

    if (req.method === "PUT" && url.pathname === "/api/projects/autosave") {
      const document = await parseBody(req);
      validateProjectDocument(document);
      const saved = writeProjectFile(AUTOSAVE, document, false);
      return send(res, 200, { ok: true, updatedAt: saved.updatedAt });
    }

    if (
      req.method === "GET" &&
      parts[0] === "api" &&
      parts[1] === "projects" &&
      parts[2] &&
      parts[3] === "versions" &&
      parts.length === 4
    ) {
      const id = parts[2];
      if (!validProjectId(id)) {
        return send(res, 400, { error: "Invalid project ID." });
      }

      const prefix = `${id}-`;
      const files = fs.readdirSync(PROJECT_BACKUPS)
        .filter(name =>
          name.startsWith(prefix) &&
          /^[0-9]+\.json$/.test(name.slice(prefix.length))
        )
        .sort()
        .reverse();

      const versions = [];

      for (const file of files) {
        try {
          const document = JSON.parse(
            fs.readFileSync(path.join(PROJECT_BACKUPS, file), "utf8")
          );
          validateProjectDocument(document);
          if (document.id !== id) continue;

          versions.push({
            file,
            name: document.name,
            updatedAt: document.updatedAt || document.createdAt || "",
            clipCount: document.clips.length
          });
        } catch {
          // Skip damaged backup files without deleting them.
        }
      }

      return send(res, 200, { versions });
    }

    if (
      req.method === "POST" &&
      parts[0] === "api" &&
      parts[1] === "projects" &&
      parts[2] &&
      parts[3] === "restore" &&
      parts.length === 4
    ) {
      const id = parts[2];
      if (!validProjectId(id)) {
        return send(res, 400, { error: "Invalid project ID." });
      }

      const body = await parseBody(req);
      const backupName = body?.file;
      const prefix = `${id}-`;

      if (
        typeof backupName !== "string" ||
        path.basename(backupName) !== backupName ||
        !backupName.startsWith(prefix) ||
        !/^[0-9]+\.json$/.test(backupName.slice(prefix.length))
      ) {
        return send(res, 400, { error: "Invalid backup filename." });
      }

      const currentFile = path.join(PROJECTS, `${id}.json`);
      const backupFile = path.join(PROJECT_BACKUPS, backupName);

      if (!fs.existsSync(currentFile)) {
        return send(res, 404, { error: "Current project not found." });
      }
      if (!fs.existsSync(backupFile)) {
        return send(res, 404, { error: "That project version no longer exists." });
      }

      const previousVersion = JSON.parse(fs.readFileSync(backupFile, "utf8"));
      validateProjectDocument(previousVersion);

      if (previousVersion.id !== id) {
        return send(res, 400, { error: "Backup does not belong to this project." });
      }

      // Preserve the currently saved project as another version before restoring.
      const restored = writeProjectFile(currentFile, previousVersion, true);
      return send(res, 200, { project: restored });
    }

    if (
      req.method === "GET" &&
      parts[0] === "api" &&
      parts[1] === "projects" &&
      parts[2] &&
      parts.length === 3
    ) {
      const id = parts[2];
      if (!validProjectId(id)) return send(res, 400, { error: "Invalid project ID." });

      const file = path.join(PROJECTS, `${id}.json`);
      if (!fs.existsSync(file)) return send(res, 404, { error: "Project not found." });

      const document = JSON.parse(fs.readFileSync(file, "utf8"));
      validateProjectDocument(document);
      return send(res, 200, document);
    }

    if (
      req.method === "PUT" &&
      parts[0] === "api" &&
      parts[1] === "projects" &&
      parts[2] &&
      parts.length === 3
    ) {
      const id = parts[2];
      if (!validProjectId(id)) return send(res, 400, { error: "Invalid project ID." });

      const document = await parseBody(req);
      validateProjectDocument(document);

      if (document.id !== id) {
        return send(res, 400, { error: "Project ID does not match the requested file." });
      }

      const file = path.join(PROJECTS, `${id}.json`);
      const saved = writeProjectFile(file, document, true);
      return send(res, 200, projectSummary(saved));
    }

    if (
      req.method === "DELETE" &&
      parts[0] === "api" &&
      parts[1] === "media" &&
      parts[2] &&
      parts.length === 3
    ) {
      const id = parts[2];

      if (!validProjectId(id)) {
        return send(res, 400, { error: "Invalid media ID." });
      }

      const index = assets.findIndex(item => item.id === id);
      if (index < 0) {
        return send(res, 404, { error: "Media item not found." });
      }

      const asset = assets[index];

      if (
        typeof asset.file !== "string" ||
        path.basename(asset.file) !== asset.file
      ) {
        return send(res, 400, { error: "Invalid media storage filename." });
      }

      const sourceFile = path.join(MEDIA, asset.file);
      const tombstone = path.join(
        MEDIA,
        `.katz-studio-delete-${crypto.randomUUID()}`
      );

      let movedFile = false;

      // Move the file temporarily so a registry-write failure can be rolled back.
      if (fs.existsSync(sourceFile)) {
        fs.renameSync(sourceFile, tombstone);
        movedFile = true;
      }

      assets.splice(index, 1);

      try {
        saveAssets();
      } catch (error) {
        assets.splice(index, 0, asset);

        if (movedFile && fs.existsSync(tombstone)) {
          fs.renameSync(tombstone, sourceFile);
        }

        throw error;
      }

      if (movedFile && fs.existsSync(tombstone)) {
        try {
          fs.unlinkSync(tombstone);
        } catch (error) {
          console.error("Could not remove temporary media file:", error);
        }
      }

      return send(res, 200, {
        ok: true,
        id,
        name: asset.name,
        message: "Media removed. Project references were preserved."
      });
    }

    if (req.method === "GET" && parts[0] === "api" && parts[1] === "media" && parts[2]) {
      const asset = assets.find(item => item.id === parts[2]);
      if (!asset) return send(res, 404, { error: "Media not found." });

      const file = path.join(MEDIA, asset.file);
      const stat = fs.statSync(file);
      const range = req.headers.range;
      const headers = {
        "Content-Type": asset.mime,
        "Accept-Ranges": "bytes",
        "Access-Control-Allow-Origin": res.getHeader("Access-Control-Allow-Origin") || "http://localhost:5173",
      };

      if (range) {
        const match = range.match(/bytes=(\d*)-(\d*)/);
        if (!match) {
          res.writeHead(416);
          return res.end();
        }
        const start = Number(match[1] || 0);
        const end = Math.min(Number(match[2] || stat.size - 1), stat.size - 1);
        if (start > end || start >= stat.size) {
          res.writeHead(416);
          return res.end();
        }
        headers["Content-Range"] = `bytes ${start}-${end}/${stat.size}`;
        headers["Content-Length"] = end - start + 1;
        res.writeHead(206, headers);
        return fs.createReadStream(file, { start, end }).pipe(res);
      }

      headers["Content-Length"] = stat.size;
      res.writeHead(200, headers);
      return fs.createReadStream(file).pipe(res);
    }


    if (
      req.method === "POST" &&
      url.pathname === "/api/animation-export/start"
    ) {
      const request = await parseBody(req);
      const format = String(request?.format || "");
      const formatInfo = ANIMATION_EXPORT_FORMATS[format];

      if (!formatInfo) {
        return send(res, 400, { error: "Unsupported animation export format." });
      }

      const width = Math.round(safeNumber(request.width));
      const height = Math.round(safeNumber(request.height));
      const fps = safeNumber(request.fps);
      const duration = safeNumber(request.duration);
      const frameCount = Math.round(safeNumber(request.frameCount));

      if (
        width < 16 || height < 16 ||
        width > 4096 || height > 4096 ||
        width * height > 16777216 ||
        fps < 1 || fps > 60 ||
        duration < 0.1 || duration > 20 ||
        frameCount !== Math.ceil(duration * fps) ||
        frameCount < 1 || frameCount > 600
      ) {
        return send(res, 400, {
          error: "Animation dimensions, frame rate or duration are outside supported limits."
        });
      }

      if (format === "mp4" && (width % 2 !== 0 || height % 2 !== 0)) {
        return send(res, 400, {
          error: "MP4 requires even canvas dimensions."
        });
      }

      const id = crypto.randomUUID();
      const tempDir = fs.mkdtempSync(
        path.join(os.tmpdir(), "katz-animation-export-")
      );

      const job = {
        id,
        format,
        width,
        height,
        fps,
        duration,
        frameCount,
        status: "uploading",
        progress: 0,
        error: "",
        output: `${id}.${formatInfo.extension}`,
        filename: formatInfo.filename,
        tempDir,
        receivedFrames: new Set(),
        child: null,
        cancelled: false
      };

      animationExportJobs.set(id, job);
      return send(res, 201, { id, status: job.status });
    }

    if (
      parts[0] === "api" &&
      parts[1] === "animation-export" &&
      parts[2]
    ) {
      const id = parts[2];
      const job = animationExportJobs.get(id);

      if (!job) {
        return send(res, 404, { error: "Animation export job not found." });
      }

      if (
        req.method === "POST" &&
        parts[3] === "frames" &&
        parts.length === 5
      ) {
        if (job.status !== "uploading") {
          return send(res, 409, { error: "This export is no longer accepting frames." });
        }

        const index = Number(parts[4]);
        if (
          !Number.isInteger(index) ||
          index < 0 ||
          index >= job.frameCount
        ) {
          return send(res, 400, { error: "Invalid animation frame number." });
        }

        if (job.receivedFrames.has(index)) {
          return send(res, 409, { error: "This animation frame was already uploaded." });
        }

        const chunks = [];
        let byteLength = 0;
        let tooLarge = false;

        for await (const chunk of req) {
          byteLength += chunk.length;

          if (byteLength > 18 * 1024 * 1024) {
            tooLarge = true;
            chunks.length = 0;
            continue;
          }

          if (!tooLarge) chunks.push(chunk);
        }

        if (tooLarge) {
          return send(res, 413, { error: "An animation frame exceeds the 18 MB limit." });
        }

        const buffer = Buffer.concat(chunks, byteLength);
        const pngSignature = Buffer.from([
          0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a
        ]);

        if (
          buffer.length < 8 ||
          !buffer.subarray(0, 8).equals(pngSignature)
        ) {
          return send(res, 400, { error: "Uploaded animation frame is not a PNG." });
        }

        const filename = `frame-${String(index).padStart(6, "0")}.png`;
        fs.writeFileSync(path.join(job.tempDir, filename), buffer);
        job.receivedFrames.add(index);
        job.progress = Math.min(
          50,
          Math.round(job.receivedFrames.size / job.frameCount * 50)
        );

        res.writeHead(204);
        return res.end();
      }

      if (
        req.method === "POST" &&
        parts[3] === "finish" &&
        parts.length === 4
      ) {
        if (job.status !== "uploading") {
          return send(res, 409, { error: "This export has already been started." });
        }

        if (job.receivedFrames.size !== job.frameCount) {
          return send(res, 400, {
            error: `Expected ${job.frameCount} frames, received ${job.receivedFrames.size}.`
          });
        }

        job.status = "running";
        job.progress = 50;
        startAnimationEncoding(job);

        return send(res, 202, {
          id: job.id,
          status: job.status,
          progress: job.progress
        });
      }

      if (
        req.method === "GET" &&
        parts[3] === "status" &&
        parts.length === 4
      ) {
        return send(res, 200, {
          id: job.id,
          format: job.format,
          status: job.status,
          progress: job.progress,
          error: job.error
        });
      }

      if (
        req.method === "POST" &&
        parts[3] === "cancel" &&
        parts.length === 4
      ) {
        if (job.status !== "completed") {
          job.cancelled = true;
          job.status = "failed";
          job.error = "Export cancelled.";

          if (job.child) job.child.kill();
          job.child = null;
          removeAnimationTemp(job);

          try {
            fs.rmSync(path.join(EXPORTS, job.output), { force: true });
          } catch {}
        }

        return send(res, 200, { id: job.id, status: job.status });
      }

      if (
        req.method === "GET" &&
        parts[3] === "download" &&
        parts.length === 4
      ) {
        if (job.status !== "completed") {
          return send(res, 409, { error: "Animation export is not ready." });
        }

        const file = path.join(EXPORTS, job.output);
        if (!fs.existsSync(file)) {
          return send(res, 404, { error: "The exported animation file is missing." });
        }

        const info = ANIMATION_EXPORT_FORMATS[job.format];
        res.writeHead(200, {
          "Content-Type": info.mime,
          "Content-Length": fs.statSync(file).size,
          "Content-Disposition": `attachment; filename="${info.filename}"`,
          "X-Content-Type-Options": "nosniff"
        });

        return fs.createReadStream(file).pipe(res);
      }
    }

    if (req.method === "POST" && url.pathname === "/api/export") {
      const request = await parseBody(req);
      const job = startExport(request);
      return send(res, 202, {
        id: job.id, status: job.status,
        encoder: job.encoder, hardware: job.hardware,
        audioMode: job.audioMode,
      });
    }

    if (req.method === "GET" && parts[0] === "api" && parts[1] === "jobs" && parts[2]) {
      const job = jobs.get(parts[2]);
      if (!job) return send(res, 404, { error: "Export job not found." });
      return send(res, 200, {
        id: job.id, status: job.status, progress: job.progress,
        encoder: job.encoder, hardware: job.hardware,
        audioMode: job.audioMode,
        error: job.error,
        download: job.status === "completed" ? `/api/exports/${job.id}` : null,
      });
    }

    if (req.method === "GET" && parts[0] === "api" && parts[1] === "exports" && parts[2]) {
      const job = jobs.get(parts[2]);
      if (!job || job.status !== "completed") {
        return send(res, 404, { error: "Export is not ready." });
      }
      const file = path.join(EXPORTS, job.output);
      res.writeHead(200, {
        "Content-Type": "video/mp4",
        "Content-Length": fs.statSync(file).size,
        "Content-Disposition": `attachment; filename="KatZ Studio-${job.id}.mp4"`,
        "Access-Control-Allow-Origin": res.getHeader("Access-Control-Allow-Origin") || "http://localhost:5173",
      });
      return fs.createReadStream(file).pipe(res);
    }

    if (serveDesktopWeb(req, res, url)) return;

    return send(res, 404, { error: "Route not found." });
  } catch (error) {
    console.error(error);
    return send(res, 400, { error: error.message || "Request failed." });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  const address = server.address();
  const actualPort = address && typeof address === "object"
    ? address.port
    : PORT;
  console.log(`KatZ Studio video service listening on http://127.0.0.1:${actualPort}`);
  console.log("NVENC H.264:", hardware.h264 ? "available" : "not available");
  console.log("NVENC HEVC:", hardware.hevc ? "available" : "not available");
  console.log(`Media storage: ${MEDIA}`);
  console.log(`Export storage: ${EXPORTS}`);
});

export { server };
