import type { MusicAudioClip } from "./model";
import {
  getMusicAudioClipTempoRatio,
  isMusicAudioClipTempoRatioSupported,
} from "./audioClipPlayback";

type StretchRequest = {
  id: number;
  channels: Float32Array[];
  factor: number;
  sampleRate: number;
  frameSize: number;
};

type StretchResponse = {
  id: number;
  channels?: Float32Array[];
  error?: string;
};

let workerInstance: Worker | null = null;
let nextRequestId = 1;

const pending = new Map<number, {
  resolve: (channels: Float32Array[]) => void;
  reject: (error: Error) => void;
}>();

function failPending(error: Error): void {
  for (const request of pending.values()) request.reject(error);
  pending.clear();
}

function getWorker(): Worker {
  if (workerInstance) return workerInstance;

  const worker = new Worker(
    new URL("./audioTimeStretch.worker.ts", import.meta.url),
    { type: "module" },
  );

  worker.onmessage = (event: MessageEvent<StretchResponse>) => {
    const response = event.data;
    const request = pending.get(response.id);
    if (!request) return;
    pending.delete(response.id);

    if (response.error) {
      request.reject(new Error(response.error));
    } else if (response.channels?.length) {
      request.resolve(response.channels);
    } else {
      request.reject(new Error("The time-stretch worker returned no samples."));
    }
  };

  worker.onerror = (event) => {
    failPending(new Error(event.message || "The time-stretch worker stopped."));
    worker.terminate();
    if (workerInstance === worker) workerInstance = null;
  };

  workerInstance = worker;
  return worker;
}

function requestStretch(
  channels: Float32Array[],
  factor: number,
  sampleRate: number,
): Promise<Float32Array[]> {
  const id = nextRequestId++;
  const shortestChannel = Math.min(...channels.map((channel) => channel.length));
  let frameSize = 2048;
  while (frameSize > shortestChannel && frameSize > 64) frameSize >>= 1;

  const request: StretchRequest = {
    id,
    channels,
    factor,
    sampleRate,
    frameSize,
  };

  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    try {
      getWorker().postMessage(
        request,
        channels.map((channel) => channel.buffer as ArrayBuffer),
      );
    } catch (error) {
      pending.delete(id);
      reject(error instanceof Error
        ? error
        : new Error("Could not send audio to the stretch worker."));
    }
  });
}

function fitToFrameCount(source: Float32Array, targetLength: number): Float32Array {
  if (source.length === targetLength) return source;
  if (source.length < 1 || targetLength < 1) {
    throw new Error("The time-stretch processor returned an empty channel.");
  }

  const result = new Float32Array(targetLength);
  if (targetLength === 1) {
    result[0] = source[0];
    return result;
  }

  const scale = (source.length - 1) / (targetLength - 1);
  for (let index = 0; index < targetLength; index += 1) {
    const position = index * scale;
    const lower = Math.floor(position);
    const upper = Math.min(source.length - 1, lower + 1);
    const fraction = position - lower;
    result[index] = source[lower] * (1 - fraction) + source[upper] * fraction;
  }
  return result;
}

export function getMusicAudioClipTempoCacheKey(
  clip: MusicAudioClip,
  projectBpm: number,
  sampleRate: number,
): string {
  return JSON.stringify([
    clip.id,
    clip.assetId,
    clip.sourceStartSeconds,
    clip.sourceEndSeconds,
    clip.sourceBpm ?? projectBpm,
    projectBpm,
    sampleRate,
  ]);
}

/** Create a pitch-preserved, linked-stereo buffer for the clip's trimmed region. */
export async function createMusicAudioClipTempoSyncedBuffer(
  context: BaseAudioContext,
  sourceBuffer: AudioBuffer,
  clip: MusicAudioClip,
  projectBpm: number,
): Promise<AudioBuffer> {
  const ratio = getMusicAudioClipTempoRatio(clip, projectBpm);
  if (!isMusicAudioClipTempoRatioSupported(ratio)) {
    throw new Error(
      `Tempo Sync requires a ${Number.isFinite(ratio) ? ratio.toFixed(2) : "invalid"}x stretch. Supported range is 0.50x–2.00x.`,
    );
  }

  const sampleRate = sourceBuffer.sampleRate;
  const startFrame = Math.max(0, Math.floor(clip.sourceStartSeconds * sampleRate));
  const endFrame = Math.min(
    sourceBuffer.length,
    Math.ceil(clip.sourceEndSeconds * sampleRate),
  );
  const inputFrames = endFrame - startFrame;

  if (inputFrames < 64) {
    throw new Error("This audio clip is too short to time-stretch.");
  }

  const targetFrames = Math.max(1, Math.round(inputFrames * ratio));
  const output = context.createBuffer(
    sourceBuffer.numberOfChannels,
    targetFrames,
    sampleRate,
  );
  const inputChannels = Array.from(
    { length: sourceBuffer.numberOfChannels },
    (_, channel) => sourceBuffer.getChannelData(channel).slice(startFrame, endFrame),
  );

  const stretchedChannels = Math.abs(ratio - 1) < 0.000001
    ? inputChannels
    : await requestStretch(inputChannels, ratio, sampleRate);

  if (stretchedChannels.length !== output.numberOfChannels) {
    throw new Error("The time-stretch processor changed the channel count.");
  }

  for (let channel = 0; channel < output.numberOfChannels; channel += 1) {
    output.getChannelData(channel).set(
      fitToFrameCount(stretchedChannels[channel], targetFrames),
    );
  }
  return output;
}
