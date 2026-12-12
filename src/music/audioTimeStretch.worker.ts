import pvocLock from "@audio/stretch-pvoc-lock";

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

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<StretchRequest>) => void) | null;
  postMessage: (message: StretchResponse, transfer?: Transferable[]) => void;
};

workerScope.onmessage = (event) => {
  const request = event.data;
  try {
    if (
      !Number.isFinite(request.factor) ||
      request.factor < 0.25 ||
      request.factor > 4 ||
      !Number.isFinite(request.sampleRate) ||
      request.sampleRate <= 0 ||
      !Array.isArray(request.channels) ||
      request.channels.length < 1 ||
      request.channels.some((channel) => !(channel instanceof Float32Array))
    ) {
      throw new Error("Invalid audio time-stretch request.");
    }

    const frameSize = Math.max(64, request.frameSize);
    const output = pvocLock(request.channels, {
      factor: request.factor,
      together: true,
      sampleRate: request.sampleRate,
      frameSize,
      hopSize: Math.max(16, frameSize >> 2),
    });

    if (
      !Array.isArray(output) ||
      output.length !== request.channels.length ||
      output.some((channel) => !(channel instanceof Float32Array) || channel.length === 0)
    ) {
      throw new Error("The time-stretch processor returned invalid audio.");
    }

    workerScope.postMessage(
      { id: request.id, channels: output },
      output.map((channel) => channel.buffer as ArrayBuffer),
    );
  } catch (error) {
    workerScope.postMessage({
      id: request.id,
      error: error instanceof Error ? error.message : "Audio time stretching failed.",
    });
  }
};
