export type WavBitDepth = 16 | 24 | 32;

export function createWavBlob(
  audio: AudioBuffer,
  bitDepth: WavBitDepth = 16,
): Blob {
  if (bitDepth !== 16 && bitDepth !== 24 && bitDepth !== 32) {
    throw new Error("Unsupported WAV bit depth. Choose 16, 24 or 32-bit PCM.");
  }

  const channels = 2;
  const bytesPerSample = bitDepth / 8;
  const blockAlign = channels * bytesPerSample;
  const dataBytes = audio.length * blockAlign;
  if (dataBytes + 36 > 0xffffffff) {
    throw new Error("WAV export exceeds the RIFF file size limit.");
  }

  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);
  const write = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) {
      view.setUint8(offset + i, value.charCodeAt(i));
    }
  };

  write(0, "RIFF");
  view.setUint32(4, 36 + dataBytes, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, audio.sampleRate, true);
  view.setUint32(28, audio.sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  write(36, "data");
  view.setUint32(40, dataBytes, true);

  const left = audio.getChannelData(0);
  const right = audio.numberOfChannels > 1
    ? audio.getChannelData(1) : left;
  let offset = 44;

  for (let i = 0; i < audio.length; i++) {
    for (const raw of [left[i], right[i]]) {
      const sample = Number.isFinite(raw)
        ? Math.max(-1, Math.min(1, raw)) : 0;

      if (bitDepth === 16) {
        const value = Math.round(sample * (sample < 0 ? 32768 : 32767));
        view.setInt16(offset, value, true);
        offset += 2;
      } else if (bitDepth === 24) {
        const value = Math.round(sample * (sample < 0 ? 8388608 : 8388607));
        const encoded = value < 0 ? value + 0x1000000 : value;
        view.setUint8(offset, encoded & 0xff);
        view.setUint8(offset + 1, (encoded >>> 8) & 0xff);
        view.setUint8(offset + 2, (encoded >>> 16) & 0xff);
        offset += 3;
      } else {
        const value = Math.round(sample * (sample < 0 ? 2147483648 : 2147483647));
        view.setInt32(offset, value, true);
        offset += 4;
      }
    }
  }

  return new Blob([buffer], { type: "audio/wav" });
}

export function encodeFlac(audio: AudioBuffer): Promise<Blob> {
  const samples = new Float32Array(audio.length * 2);
  const left = audio.getChannelData(0);
  const right = audio.numberOfChannels > 1
    ? audio.getChannelData(1) : left;

  for (let i = 0; i < audio.length; i++) {
    samples[i * 2] = left[i];
    samples[i * 2 + 1] = right[i];
  }

  const url = window.location.protocol === "file:"
    ? new URL("./flac-encoder.worker.js", window.location.href)
    : new URL(`${import.meta.env.BASE_URL}flac-encoder.worker.js`, window.location.href);
  const worker = new Worker(url);

  return new Promise((resolve, reject) => {
    worker.onmessage = (event: MessageEvent<{
      ok: boolean;
      buffer?: ArrayBuffer;
      error?: string;
    }>) => {
      worker.terminate();
      if (event.data.ok && event.data.buffer) {
        resolve(new Blob([event.data.buffer], { type: "audio/flac" }));
      } else {
        reject(new Error(event.data.error || "FLAC export failed."));
      }
    };

    worker.onerror = (event) => {
      worker.terminate();
      reject(new Error(event.message || "FLAC encoder worker failed."));
    };

    worker.postMessage(
      { samples: samples.buffer, sampleRate: audio.sampleRate },
      [samples.buffer]
    );
  });
}

export function downloadAudio(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
