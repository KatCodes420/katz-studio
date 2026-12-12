import { app } from "electron";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createConnection } from "node:net";
import { access, stat } from "node:fs/promises";
import path from "node:path";
import { getDefaultVst3SearchPaths, scanVst3Plugins as scanBundles } from "./vst3-scanner.mjs";

let activeHost = null;
const offlineHosts = new Map();

function executablePath(binaryName = "katz-vst3-server") {
  if (!["linux", "win32", "darwin"].includes(process.platform)) {
    throw new Error(`VST3 hosting is not supported on ${process.platform}.`);
  }

  const executable = process.platform === "win32"
    ? `${binaryName}.exe`
    : binaryName;

  if (app.isPackaged) {
    return path.join(process.resourcesPath, "bin", executable);
  }

  const buildDirectory = path.join(
    app.getAppPath(), "native", "vst3-host", "build"
  );

  return process.platform === "win32"
    ? path.join(buildDirectory, "Release", executable)
    : path.join(buildDirectory, executable);
}

async function inspectVst3Bundle(pluginPath) {
  const executable = executablePath("katz-vst3-host");
  await access(executable);

  return new Promise((resolve, reject) => {
    const child = spawn(executable, ["inspect", pluginPath], {
      stdio: ["ignore", "pipe", "pipe"],
      windowsHide: true,
    });

    let stdout = "";
    let stderr = "";
    let failure = null;
    let settled = false;

    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      callback(value);
    };

    const timer = setTimeout(() => {
      failure = new Error("VST3 inspection timed out after 15 seconds.");
      child.kill();
    }, 15000);

    child.stdout.setEncoding("utf8");
    child.stdout.on("data", chunk => {
      if (stdout.length + chunk.length > 2_000_000) {
        failure = new Error("VST3 inspector output exceeded the 2 MB limit.");
        child.kill();
        return;
      }
      stdout += chunk;
    });

    child.stderr.setEncoding("utf8");
    child.stderr.on("data", chunk => {
      if (stderr.length < 24000) stderr += chunk.slice(0, 24000 - stderr.length);
    });

    child.once("error", error => finish(reject, error));
    child.once("close", (code, signal) => {
      if (failure) {
        finish(reject, failure);
        return;
      }
      if (code !== 0) {
        finish(reject, new Error(
          stderr.trim() ||
          `VST3 inspector exited with code ${code ?? "none"} and signal ${signal ?? "none"}.`
        ));
        return;
      }

      try {
        const metadata = JSON.parse(stdout);
        if (!metadata || metadata.ok !== true || !Array.isArray(metadata.classes)) {
          throw new Error("VST3 inspector returned invalid metadata.");
        }
        finish(resolve, metadata);
      } catch (error) {
        finish(reject, error);
      }
    });
  });
}

export async function scanVst3Plugins(extraSearchPaths = []) {
  const additional = Array.isArray(extraSearchPaths)
    ? extraSearchPaths.filter(value => typeof value === "string" && value.trim())
    : [];

  return scanBundles(
    [...getDefaultVst3SearchPaths(), ...additional],
    inspectVst3Bundle,
  );
}

function failPending(entry, error) {
  for (const request of entry.pending.splice(0)) {
    request.reject(error);
  }
}

function failAudioQueue(entry, error) {
  if (entry.audioInFlight) {
    entry.audioInFlight.reject(error);
    entry.audioInFlight = null;
  }

  for (const request of entry.audioQueue.splice(0)) {
    request.reject(error);
  }

  entry.audioBuffer = Buffer.alloc(0);
}

function pumpAudioQueue(entry) {
  if (
    entry.audioInFlight ||
    !entry.audioQueue.length ||
    !entry.audioSocket ||
    entry.audioSocket.destroyed
  ) return;

  const request = entry.audioQueue.shift();
  entry.audioInFlight = request;

  entry.audioSocket.write(request.packet, error => {
    if (error && entry.audioInFlight === request) {
      failAudioQueue(entry, error);
    }
  });
}

function handleAudioData(entry, chunk) {
  entry.audioBuffer = Buffer.concat([entry.audioBuffer, chunk]);

  while (entry.audioInFlight) {
    const request = entry.audioInFlight;
    const channelBytes = request.frames * 4;
    const responseBytes = channelBytes * 2;

    if (entry.audioBuffer.length < responseBytes) return;

    const response = entry.audioBuffer.subarray(0, responseBytes);
    entry.audioBuffer = entry.audioBuffer.subarray(responseBytes);

    const left = Buffer.from(response.subarray(0, channelBytes));
    const right = Buffer.from(response.subarray(channelBytes, responseBytes));

    entry.audioInFlight = null;
    request.resolve({
      ok: true,
      left: left.buffer.slice(left.byteOffset, left.byteOffset + left.byteLength),
      right: right.buffer.slice(right.byteOffset, right.byteOffset + right.byteLength),
    });

    pumpAudioQueue(entry);
  }
}

async function connectAudioSocket(entry) {
  if (!Number.isInteger(entry.audioPort) || entry.audioPort < 1 || entry.audioPort > 65535) {
    throw new Error("VST3 host did not provide a valid audio port.");
  }

  const socket = createConnection({
    host: "127.0.0.1",
    port: entry.audioPort,
  });
  entry.audioSocket = socket;
  entry.audioBuffer = Buffer.alloc(0);

  socket.on("data", chunk => handleAudioData(entry, chunk));
  socket.on("error", error => failAudioQueue(entry, error));
  socket.on("close", () => {
    failAudioQueue(entry, new Error("VST3 audio connection closed."));
  });

  await new Promise((resolve, reject) => {
    const onError = error => {
      socket.removeListener("connect", onConnect);
      reject(error);
    };
    const onConnect = () => {
      socket.removeListener("error", onError);
      resolve();
    };

    socket.once("error", onError);
    socket.once("connect", onConnect);
  });
}

function handleOutput(entry, line) {
  let message;

  try {
    message = JSON.parse(line);
  } catch {
    console.error("[KatZ VST3] Invalid server response:", line);
    return;
  }

  if (!entry.ready) {
    if (message.ok && message.event === "ready") {
      entry.ready = true;
      entry.instrument = message.instrument === true;
      entry.inputBuses = Array.isArray(message.inputBuses)
        ? message.inputBuses
        : [];
      entry.maxBlock = Number.isInteger(message.maxBlock) ? message.maxBlock : 512;
      entry.sampleRate = Number.isFinite(message.sampleRate) ? message.sampleRate : 48000;
      entry.offline = message.offline === true;
      clearTimeout(entry.startTimer);
      entry.resolveReady(message);
    } else {
      entry.rejectReady(new Error(message.error || "VST3 plugin failed to initialize."));
      entry.child.kill("SIGTERM");
    }
    return;
  }

  const request = entry.pending.shift();

  if (request) {
    request.resolve(message);
  } else {
    console.warn("[KatZ VST3] Unrequested server message:", message);
  }
}

function sendLine(entry, line) {
  if (entry.closed || !entry.ready) {
    return Promise.reject(new Error("VST3 host is not running."));
  }

  return new Promise((resolve, reject) => {
    entry.pending.push({ resolve, reject });

    entry.child.stdin.write(`${line}\n`, error => {
      if (!error) return;

      const index = entry.pending.findIndex(
        request => request.resolve === resolve
      );

      if (index >= 0) entry.pending.splice(index, 1);
      reject(error);
    });
  });
}

export async function loadVst3Host(pluginPath) {
  await stopVst3Host();

  if (path.extname(pluginPath).toLowerCase() !== ".vst3") {
    throw new Error("Please select a VST3 plugin bundle (.vst3).");
  }

  const pluginInfo = await stat(pluginPath);
  if (!pluginInfo.isDirectory()) {
    throw new Error("Select a VST3 plugin bundle directory.");
  }

  const executable = executablePath();
  await access(executable);

  const child = spawn(executable, [pluginPath], {
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true
  });

  let resolveExit;
  const entry = {
    child,
    pluginPath,
    audioPort: null,
    editorOpen: false,
    instrument: false,
    plugin: null,
    classId: null,
    ready: false,
    closed: false,
    buffer: "",
    pending: [],
    audioSocket: null,
    audioBuffer: Buffer.alloc(0),
    audioQueue: [],
    audioInFlight: null,
    inputBuses: [],
    resolveReady: null,
    rejectReady: null,
    startTimer: null,
    exitPromise: new Promise(resolve => {
      resolveExit = resolve;
    })
  };

  activeHost = entry;

  const readyPromise = new Promise((resolve, reject) => {
    entry.resolveReady = resolve;
    entry.rejectReady = reject;
  });

  child.stdout.setEncoding("utf8");
  child.stdout.on("data", chunk => {
    entry.buffer += chunk;

    let newline;
    while ((newline = entry.buffer.indexOf("\n")) >= 0) {
      const line = entry.buffer.slice(0, newline).trim();
      entry.buffer = entry.buffer.slice(newline + 1);

      if (line) handleOutput(entry, line);
    }
  });

  child.stderr.setEncoding("utf8");
  child.stderr.on("data", chunk => {
    console.error("[KatZ VST3]", chunk.trim());
  });

  child.stdin.on("error", () => {});

  child.once("error", error => {
    entry.rejectReady?.(error);
    failPending(entry, error);
  });

  child.once("exit", (code, signal) => {
    entry.closed = true;
    clearTimeout(entry.startTimer);
    resolveExit({ code, signal });

    const error = new Error(
      `VST3 host exited (code ${code ?? "none"}, signal ${signal ?? "none"}).`
    );

    entry.rejectReady?.(error);
    failPending(entry, error);
    failAudioQueue(entry, error);

    if (activeHost === entry) activeHost = null;
  });

  entry.startTimer = setTimeout(() => {
    entry.rejectReady?.(new Error("VST3 plugin initialization timed out."));
    child.kill("SIGTERM");
  }, 20000);

  try {
    const result = await readyPromise;
    entry.plugin = result.plugin;
    entry.classId = result.classId;
    entry.audioPort = result.audioPort;
    await connectAudioSocket(entry);
    return { ...result, audio: true, instrument: entry.instrument };
  } catch (error) {
    await stopVst3Host();
    throw error;
  }
}


export async function beginVst3OfflineRender(sampleRate) {
  if (![44100, 48000, 96000].includes(sampleRate)) {
    throw new Error("Offline VST3 sample rate must be 44100, 48000, or 96000.");
  }

  const liveHost = await requireActive();
  if (!liveHost.pluginPath || !liveHost.classId) {
    throw new Error("The active VST3 plugin does not have a usable bundle path or class ID.");
  }

  const savedState = await sendLine(liveHost, "saveState");
  if (
    !savedState?.ok ||
    typeof savedState.component !== "string" ||
    typeof savedState.controller !== "string" ||
    !savedState.component ||
    !savedState.controller ||
    savedState.component.length + savedState.controller.length > 90000000
  ) {
    throw new Error(savedState?.error || "Could not capture the active VST3 plugin state.");
  }

  const executable = executablePath();
  await access(executable);

  const sessionId = randomUUID();
  const child = spawn(
    executable,
    [liveHost.pluginPath, "--offline", String(sampleRate)],
    {
      stdio: ["pipe", "pipe", "pipe"],
      windowsHide: true,
    }
  );

  let resolveExit;
  const entry = {
    child,
    pluginPath: liveHost.pluginPath,
    sessionId,
    audioPort: null,
    editorOpen: false,
    instrument: false,
    plugin: null,
    classId: null,
    ready: false,
    closed: false,
    buffer: "",
    pending: [],
    audioSocket: null,
    audioBuffer: Buffer.alloc(0),
    audioQueue: [],
    audioInFlight: null,
    inputBuses: [],
    resolveReady: null,
    rejectReady: null,
    startTimer: null,
    maxBlock: 4096,
    sampleRate,
    offline: true,
    exitPromise: new Promise(resolve => {
      resolveExit = resolve;
    }),
  };

  offlineHosts.set(sessionId, entry);

  const readyPromise = new Promise((resolve, reject) => {
    entry.resolveReady = resolve;
    entry.rejectReady = reject;
  });

  child.stdout.setEncoding("utf8");
  child.stdout.on("data", chunk => {
    entry.buffer += chunk;

    let newline;
    while ((newline = entry.buffer.indexOf("\n")) >= 0) {
      const line = entry.buffer.slice(0, newline).trim();
      entry.buffer = entry.buffer.slice(newline + 1);
      if (line) handleOutput(entry, line);
    }
  });

  child.stderr.setEncoding("utf8");
  child.stderr.on("data", chunk => {
    console.error("[KatZ VST3 offline]", chunk.trim());
  });

  child.stdin.on("error", () => {});

  child.once("error", error => {
    entry.rejectReady?.(error);
    failPending(entry, error);
  });

  child.once("exit", (code, signal) => {
    entry.closed = true;
    clearTimeout(entry.startTimer);
    resolveExit({ code, signal });
    offlineHosts.delete(sessionId);

    const error = new Error(
      `Offline VST3 host exited (code ${code ?? "none"}, signal ${signal ?? "none"}).`
    );
    entry.rejectReady?.(error);
    failPending(entry, error);
    failAudioQueue(entry, error);
  });

  entry.startTimer = setTimeout(() => {
    entry.rejectReady?.(new Error("Offline VST3 plugin initialization timed out."));
    child.kill("SIGTERM");
  }, 20000);

  try {
    const result = await readyPromise;

    entry.plugin = result.plugin;
    entry.classId = result.classId;
    entry.audioPort = result.audioPort;

    if (
      result.offline !== true ||
      result.sampleRate !== sampleRate ||
      result.classId !== liveHost.classId ||
      !Number.isInteger(result.maxBlock) ||
      result.maxBlock < 1 ||
      result.maxBlock > 4096
    ) {
      throw new Error("Offline VST3 host returned unexpected plugin, mode, or audio settings.");
    }

    await connectAudioSocket(entry);

    const restored = await sendLine(
      entry,
      `loadState ${savedState.component} ${savedState.controller}`
    );
    if (!restored?.ok) {
      throw new Error(restored?.error || "Offline VST3 plugin state could not be restored.");
    }

    return {
      ok: true,
      offline: true,
      sessionId,
      plugin: entry.plugin,
      classId: entry.classId,
      instrument: entry.instrument,
      sampleRate: entry.sampleRate,
      maxBlock: entry.maxBlock,
      inputBuses: entry.inputBuses ?? [],
    };
  } catch (error) {
    await stopHostEntry(entry);
    throw error;
  }
}

export function sendVst3Command(request) {
  if (!request || typeof request !== "object") {
    throw new Error("Invalid VST3 command.");
  }

  if (request.action === "parameters") {
    return requireActive().then(entry => sendLine(entry, "parameters"));
  }

  if (["openEditor", "closeEditor", "editorStatus"].includes(request.action)) {
    return requireActive().then(async entry => {
      const response = await sendLine(entry, request.action);
      if (typeof response.editorOpen === "boolean") {
        entry.editorOpen = response.editorOpen;
      }
      return response;
    });
  }

  if (request.action === "saveState") {
    return requireActive().then(entry => sendLine(entry, "saveState"));
  }

  if (request.action === "loadState") {
    const { component, controller } = request;
    const validState = value =>
      typeof value === "string" &&
      value.length > 0 &&
      value.length <= 90000000 &&
      (value === "-" ||
        (value.length % 4 === 0 &&
         /^[A-Za-z0-9+/]*={0,2}$/.test(value)));

    if (!validState(component) || !validState(controller) ||
        component.length + controller.length > 90000000) {
      throw new Error("Invalid or oversized VST3 state data.");
    }

    return requireActive().then(entry =>
      sendLine(entry, `loadState ${component} ${controller}`)
    );
  }

  if (request.action === "get" || request.action === "set") {
    const { id, value } = request;

    if (!Number.isInteger(id) || id < 0 || id > 0xffffffff) {
      throw new Error("Invalid VST3 parameter ID.");
    }

    if (request.action === "get") {
      return requireActive().then(entry => sendLine(entry, `get ${id}`));
    }

    if (typeof value !== "number" || !Number.isFinite(value)
        || value < 0 || value > 1) {
      throw new Error("Parameter value must be between 0 and 1.");
    }

    return requireActive().then(
      entry => sendLine(entry, `set ${id} ${value}`)
    );
  }

  throw new Error("Unsupported VST3 command.");
}

async function requireActive() {
  if (!activeHost || !activeHost.ready || activeHost.closed) {
    throw new Error("No VST3 plugin is loaded.");
  }
  return activeHost;
}

async function processAudioBlockForEntry(
  entry, leftValue, rightValue, transportValue, eventsValue = [],
  sidechainsValue = []
) {
  const toBuffer = value => {
    if (value instanceof ArrayBuffer) return Buffer.from(value);
    if (ArrayBuffer.isView(value)) {
      return Buffer.from(value.buffer, value.byteOffset, value.byteLength);
    }
    throw new Error("Audio channels must be Float32Array data.");
  };

  const left = toBuffer(leftValue);
  const right = toBuffer(rightValue);

  if (
    left.byteLength === 0 ||
    left.byteLength !== right.byteLength ||
    left.byteLength % 4 !== 0
  ) {
    throw new Error("Invalid stereo audio block.");
  }

  const frames = left.byteLength / 4;
  const maxBlock = Number.isInteger(entry.maxBlock) ? entry.maxBlock : 512;
  const auxiliaryBuses = (entry.inputBuses ?? [])
    .filter(bus => bus?.type === "aux");

  if (!Array.isArray(sidechainsValue) ||
      sidechainsValue.length > auxiliaryBuses.length) {
    throw new Error("Invalid VST3 auxiliary input list.");
  }

  const sidechainChannels = [];
  const silentChannel = Buffer.alloc(left.byteLength);

  for (let index = 0; index < auxiliaryBuses.length; index += 1) {
    const source = sidechainsValue[index];

    if (source == null) {
      sidechainChannels.push(silentChannel, silentChannel);
      continue;
    }

    if (typeof source !== "object") {
      throw new Error("Invalid VST3 auxiliary input channels.");
    }

    const sideLeft = toBuffer(source.left);
    const sideRight = toBuffer(source.right);

    if (sideLeft.byteLength !== left.byteLength ||
        sideRight.byteLength !== right.byteLength) {
      throw new Error(
        "VST3 auxiliary audio blocks must match the main block size."
      );
    }

    sidechainChannels.push(sideLeft, sideRight);
  }

  if (frames > maxBlock) {
    throw new Error(`VST3 audio blocks cannot exceed ${maxBlock} frames.`);
  }

  if (!entry.audioSocket || entry.audioSocket.destroyed) {
    throw new Error("VST3 audio socket is not connected.");
  }

  if (entry.audioQueue.length + (entry.audioInFlight ? 1 : 0) >= 4) {
    throw new Error("VST3 audio queue is full.");
  }

  if (!Array.isArray(eventsValue) || eventsValue.length > 2048) {
    throw new Error("Invalid VST3 audio event list.");
  }

  const transport = transportValue;
  const validDenominators = [1, 2, 4, 8, 16, 32, 64];
  if (
    !transport ||
    typeof transport.playing !== "boolean" ||
    !Number.isSafeInteger(transport.projectTimeSamples) ||
    transport.projectTimeSamples < 0 ||
    !Number.isFinite(transport.projectTimeMusic) ||
    transport.projectTimeMusic < 0 ||
    !Number.isFinite(transport.barPositionMusic) ||
    transport.barPositionMusic < 0 ||
    transport.barPositionMusic > transport.projectTimeMusic + 1e-6 ||
    !Number.isFinite(transport.tempo) ||
    transport.tempo < 1 || transport.tempo > 1000 ||
    !Number.isInteger(transport.timeSigNumerator) ||
    transport.timeSigNumerator < 1 || transport.timeSigNumerator > 64 ||
    !validDenominators.includes(transport.timeSigDenominator)
  ) {
    throw new Error("Invalid VST3 transport context.");
  }

  // Version 2 uses 16-byte event records for MIDI and parameter automation.
  const eventBytes = Buffer.alloc(eventsValue.length * 16);
  eventsValue.forEach((event, index) => {
    const isParameter = event?.type === "parameter";
    const validCommon =
      event &&
      Number.isInteger(event.sampleOffset) &&
      event.sampleOffset >= 0 &&
      event.sampleOffset < frames;

    const validParameter = isParameter &&
      Number.isInteger(event.id) &&
      event.id >= 0 && event.id <= 0xffffffff &&
      typeof event.value === "number" &&
      Number.isFinite(event.value) &&
      event.value >= 0 && event.value <= 1;

    const validMidi = !isParameter &&
      ["noteOn", "noteOff"].includes(event?.type) &&
      Number.isInteger(event.pitch) && event.pitch >= 0 && event.pitch <= 127 &&
      Number.isInteger(event.channel ?? 0) &&
      (event.channel ?? 0) >= 0 && (event.channel ?? 0) <= 15 &&
      typeof event.velocity === "number" &&
      Number.isFinite(event.velocity) &&
      event.velocity >= 0 && event.velocity <= 1;

    if (!validCommon || (!validParameter && !validMidi)) {
      throw new Error("Invalid VST3 MIDI or parameter automation event.");
    }

    const offset = index * 16;
    eventBytes.writeUInt32LE(event.sampleOffset, offset);
    eventBytes.writeUInt8(
      isParameter ? 2 : event.type === "noteOn" ? 1 : 0,
      offset + 4,
    );
    eventBytes.writeUInt8(isParameter ? 0 : (event.channel ?? 0), offset + 5);
    eventBytes.writeUInt16LE(0, offset + 6);
    eventBytes.writeUInt32LE(isParameter ? event.id : event.pitch, offset + 8);
    eventBytes.writeFloatLE(isParameter ? event.value : event.velocity, offset + 12);
  });

  // KZV3 / version 3 / 64-byte header. The last field stores the
  // auxiliary bus count; each bus then carries a stereo pair.
  const header = Buffer.alloc(64);
  const transportFlags = (transport.playing ? 1 : 0) | 2 | 4 | 8 | 16;
  header.writeUInt32LE(0x33565a4b, 0);
  header.writeUInt32LE(3, 4);
  header.writeUInt32LE(frames, 8);
  header.writeUInt32LE(eventsValue.length, 12);
  header.writeUInt32LE(transportFlags, 16);
  header.writeBigUInt64LE(BigInt(transport.projectTimeSamples), 20);
  header.writeDoubleLE(transport.projectTimeMusic, 28);
  header.writeDoubleLE(transport.barPositionMusic, 36);
  header.writeDoubleLE(transport.tempo, 44);
  header.writeUInt32LE(transport.timeSigNumerator, 52);
  header.writeUInt32LE(transport.timeSigDenominator, 56);
  header.writeUInt32LE(auxiliaryBuses.length, 60);

  const sidechainByteLength = sidechainChannels.reduce(
    (total, channel) => total + channel.byteLength, 0
  );
  const packet = Buffer.allocUnsafe(
    header.byteLength + eventBytes.byteLength +
    left.byteLength + right.byteLength + sidechainByteLength
  );
  header.copy(packet, 0);
  eventBytes.copy(packet, header.byteLength);
  left.copy(packet, header.byteLength + eventBytes.byteLength);
  right.copy(
    packet,
    header.byteLength + eventBytes.byteLength + left.byteLength
  );

  let packetOffset =
    header.byteLength + eventBytes.byteLength +
    left.byteLength + right.byteLength;

  for (const channel of sidechainChannels) {
    channel.copy(packet, packetOffset);
    packetOffset += channel.byteLength;
  }

  return new Promise((resolve, reject) => {
    entry.audioQueue.push({ packet, frames, resolve, reject });
    pumpAudioQueue(entry);
  });
}

export async function processVst3AudioBlock(
  leftValue, rightValue, transportValue, eventsValue = [], sidechainsValue = []
) {
  const entry = await requireActive();
  return processAudioBlockForEntry(
    entry, leftValue, rightValue, transportValue, eventsValue, sidechainsValue
  );
}

export async function processVst3OfflineAudioBlock(
  sessionId, leftValue, rightValue, transportValue, eventsValue = [],
  sidechainsValue = []
) {
  if (typeof sessionId !== "string" || !sessionId.trim()) {
    throw new Error("Invalid offline VST3 session ID.");
  }

  const entry = offlineHosts.get(sessionId);
  if (!entry || !entry.ready || entry.closed || entry.offline !== true) {
    throw new Error("Offline VST3 render session is not running.");
  }

  return processAudioBlockForEntry(
    entry, leftValue, rightValue, transportValue, eventsValue, sidechainsValue
  );
}

export function getVst3Status() {
  return {
    running: Boolean(activeHost && !activeHost.closed),
    loaded: Boolean(activeHost?.ready && !activeHost.closed),
    audioReady: Boolean(activeHost?.audioSocket && !activeHost.audioSocket.destroyed),
    editorOpen: Boolean(activeHost?.editorOpen),
    instrument: Boolean(activeHost?.instrument),
    inputBuses: activeHost?.inputBuses ?? [],
    classId: activeHost?.classId ?? null,
    plugin: activeHost?.plugin ?? null,
    path: activeHost?.pluginPath ?? null,
    offlineSessions: offlineHosts.size
  };
}

async function stopHostEntry(entry) {
  if (!entry) return;

  entry.audioSocket?.destroy();
  failAudioQueue(entry, new Error("VST3 host is unloading."));

  if (entry.ready && !entry.closed) {
    try {
      await sendLine(entry, "quit");
    } catch {
      entry.child.kill("SIGTERM");
    }
  } else if (!entry.closed) {
    entry.child.kill("SIGTERM");
  }

  if (!entry.closed) {
    await Promise.race([
      entry.exitPromise,
      new Promise(resolve => setTimeout(resolve, 1500))
    ]);
  }

  if (!entry.closed) entry.child.kill("SIGTERM");

  if (entry.sessionId) offlineHosts.delete(entry.sessionId);
  if (activeHost === entry) activeHost = null;
}

export async function endVst3OfflineRender(sessionId) {
  if (typeof sessionId !== "string" || !sessionId.trim()) {
    throw new Error("Invalid offline VST3 session ID.");
  }

  const entry = offlineHosts.get(sessionId);
  if (!entry) return { ok: true, closed: false };

  await stopHostEntry(entry);
  return { ok: true, closed: true };
}

export async function stopVst3Host() {
  const entries = [...offlineHosts.values()];
  if (activeHost) entries.unshift(activeHost);

  await Promise.all(entries.map(entry => stopHostEntry(entry)));
  return { ok: true, loaded: false };
}
