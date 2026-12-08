"use strict";

const libraryUrl = new URL("./vendor/libflac.js", self.location.href).href;
importScripts(libraryUrl);

const Flac = self.Flac;

function waitForReady() {
  if (Flac.isReady()) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error("FLAC encoder initialization timed out.")),
      15000
    );
    Flac.on("ready", () => {
      clearTimeout(timeout);
      resolve();
    });
  });
}

function patchStreamInfo(chunks, metadata) {
  let target = chunks[0];
  let offset = 4;

  if (!target || target.length < 4) {
    throw new Error("FLAC stream header is missing.");
  }

  if (String.fromCharCode(...target.subarray(0, 4)) !== "fLaC") {
    throw new Error("Invalid FLAC stream header.");
  }

  if (target.length === 4) {
    target = chunks[1];
    offset = 0;
  }

  if (!target || !metadata) {
    throw new Error("FLAC metadata is unavailable.");
  }

  const view = new DataView(
    target.buffer,
    target.byteOffset,
    target.byteLength
  );

  const write24 = (position, value) => {
    view.setUint8(position, (value >>> 16) & 255);
    view.setUint8(position + 1, (value >>> 8) & 255);
    view.setUint8(position + 2, value & 255);
  };

  write24(offset + 8, metadata.min_framesize);
  write24(offset + 11, metadata.max_framesize);

  const total = metadata.total_samples;
  view.setUint8(offset + 18, Math.floor(total / 16777216) & 255);
  view.setUint8(offset + 19, Math.floor(total / 65536) & 255);
  view.setUint8(offset + 20, Math.floor(total / 256) & 255);
  view.setUint8(offset + 21, total & 255);

  if (typeof metadata.md5sum === "string" && metadata.md5sum.length === 32) {
    for (let i = 0; i < 16; i++) {
      view.setUint8(
        offset + 22 + i,
        parseInt(metadata.md5sum.slice(i * 2, i * 2 + 2), 16)
      );
    }
  }
}

function mergeChunks(chunks) {
  const size = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const output = new Uint8Array(size);
  let offset = 0;

  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.length;
  }

  return output;
}

async function encodeFlac(message) {
  await waitForReady();

  const samples = new Float32Array(message.samples);
  const sampleRate = message.sampleRate;
  const channels = 2;

  if (!Number.isInteger(sampleRate) || sampleRate < 8000 || samples.length === 0 || samples.length % 2 !== 0) {
    throw new Error("Invalid stereo audio data.");
  }

  const sampleCount = samples.length / channels;
  const pcm = new Int32Array(samples.length);

  for (let i = 0; i < samples.length; i++) {
    const value = Math.max(-1, Math.min(1, samples[i]));
    pcm[i] = Math.round(value * (value < 0 ? 32768 : 32767));
  }

  const chunks = [];
  let metadata = null;

  const encoder = Flac.create_libflac_encoder(
    sampleRate, channels, 16, 5, sampleCount, false, 0
  );

  if (!encoder) throw new Error("Could not create FLAC encoder.");

  try {
    const status = Flac.init_encoder_stream(
      encoder,
      (data, bytes) => {
        chunks.push(data.slice(0, bytes));
      },
      (info) => {
        metadata = info;
      }
    );

    if (status !== 0) {
      throw new Error(`FLAC initialization failed: ${status}`);
    }

    const encoded = Flac.FLAC__stream_encoder_process_interleaved(
      encoder, pcm, sampleCount
    );

    if (!encoded) {
      throw new Error("FLAC audio encoding failed.");
    }

    if (!Flac.FLAC__stream_encoder_finish(encoder)) {
      throw new Error("FLAC finalization failed.");
    }
  } finally {
    Flac.FLAC__stream_encoder_delete(encoder);
  }

  if (!chunks.length) throw new Error("FLAC encoder returned no data.");

  patchStreamInfo(chunks, metadata);
  const result = mergeChunks(chunks);

  return result.buffer;
}

self.onmessage = async (event) => {
  try {
    const buffer = await encodeFlac(event.data);
    self.postMessage({ ok: true, buffer }, [buffer]);
  } catch (error) {
    self.postMessage({
      ok: false,
      error: error instanceof Error ? error.message : String(error)
    });
  }
};
