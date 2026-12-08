export function createWavBlob(audio: AudioBuffer): Blob {
  const channels = 2;
  const bytes = audio.length * channels * 2;
  const buffer = new ArrayBuffer(44 + bytes);
  const view = new DataView(buffer);
  const write = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) {
      view.setUint8(offset + i, value.charCodeAt(i));
    }
  };

  write(0, "RIFF");
  view.setUint32(4, 36 + bytes, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, channels, true);
  view.setUint32(24, audio.sampleRate, true);
  view.setUint32(28, audio.sampleRate * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, bytes, true);

  const left = audio.getChannelData(0);
  const right = audio.numberOfChannels > 1
    ? audio.getChannelData(1) : left;
  let offset = 44;

  for (let i = 0; i < audio.length; i++) {
    for (const sample of [left[i], right[i]]) {
      const value = Math.max(-1, Math.min(1, sample));
      view.setInt16(offset, Math.round(value * (value < 0 ? 32768 : 32767)), true);
      offset += 2;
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
