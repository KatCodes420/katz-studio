import { useEffect, useRef, useState, type RefObject } from "react";
import type { VideoScopeVisibility } from "../video/workspacePreferences";
import "./VideoScopes.css";

type VideoScopesProps = {
  stageRef: RefObject<HTMLDivElement | null>;
  playing: boolean;
  visibility: VideoScopeVisibility;
  onVisibilityChange: (next: VideoScopeVisibility) => void;
};

type ScopeCanvases = {
  histogram: HTMLCanvasElement | null;
  waveform: HTMLCanvasElement | null;
  vectorscope: HTMLCanvasElement | null;
};

function drawScopes(
  pixels: Uint8ClampedArray,
  sampleWidth: number,
  sampleHeight: number,
  canvases: ScopeCanvases
) {
  const histogram = canvases.histogram;
  const waveform = canvases.waveform;
  const vectorscope = canvases.vectorscope;

  if (histogram) {
    const bins = [
      new Uint32Array(64),
      new Uint32Array(64),
      new Uint32Array(64)
    ];

    for (let offset = 0; offset < pixels.length; offset += 4) {
      const red = pixels[offset];
      const green = pixels[offset + 1];
      const blue = pixels[offset + 2];
      bins[0][red >> 2] += 1;
      bins[1][green >> 2] += 1;
      bins[2][blue >> 2] += 1;
    }

    const histogramContext = histogram.getContext("2d");
    if (histogramContext) {
      const width = histogram.width;
      const height = histogram.height;
      histogramContext.fillStyle = "#0b1220";
      histogramContext.fillRect(0, 0, width, height);
      histogramContext.strokeStyle = "#26354a";
      histogramContext.lineWidth = 1;

      for (let line = 1; line <= 3; line += 1) {
        const y = Math.round((height * line) / 4);
        histogramContext.beginPath();
        histogramContext.moveTo(0, y);
        histogramContext.lineTo(width, y);
        histogramContext.stroke();
      }

      const maximum = Math.max(
        1,
        ...bins.map(channel => Math.max(...channel))
      );
      const channelColors = [
        "rgba(255,86,86,0.9)",
        "rgba(91,220,133,0.85)",
        "rgba(90,153,255,0.9)"
      ];

      histogramContext.globalCompositeOperation = "screen";
      bins.forEach((channel, channelIndex) => {
        histogramContext.beginPath();
        channel.forEach((count, index) => {
          const x = (index / 63) * width;
          const y = height - 3 - (count / maximum) * (height - 8);
          if (index === 0) histogramContext.moveTo(x, y);
          else histogramContext.lineTo(x, y);
        });
        histogramContext.strokeStyle = channelColors[channelIndex];
        histogramContext.lineWidth = 1.5;
        histogramContext.stroke();
      });
      histogramContext.globalCompositeOperation = "source-over";
    }
  }

  if (waveform) {
    const waveformContext = waveform.getContext("2d");
    if (waveformContext) {
      const width = waveform.width;
      const height = waveform.height;
      waveformContext.fillStyle = "#0b1220";
      waveformContext.fillRect(0, 0, width, height);
      waveformContext.strokeStyle = "#26354a";
      waveformContext.lineWidth = 1;

      for (let line = 1; line <= 3; line += 1) {
        const y = Math.round((height * line) / 4);
        waveformContext.beginPath();
        waveformContext.moveTo(0, y);
        waveformContext.lineTo(width, y);
        waveformContext.stroke();
      }

      waveformContext.fillStyle = "rgba(107,220,177,0.22)";
      for (let y = 0; y < sampleHeight; y += 1) {
        for (let x = 0; x < sampleWidth; x += 1) {
          const offset = (y * sampleWidth + x) * 4;
          const red = pixels[offset];
          const green = pixels[offset + 1];
          const blue = pixels[offset + 2];
          const luma = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
          const plotX = Math.floor((x / sampleWidth) * width);
          const plotY = Math.round((1 - luma / 255) * (height - 5)) + 2;
          waveformContext.fillRect(plotX, plotY, 1, 1);
        }
      }
    }
  }

  if (vectorscope) {
    const vectorscopeContext = vectorscope.getContext("2d");
    if (vectorscopeContext) {
      const width = vectorscope.width;
      const height = vectorscope.height;
      const centerX = width / 2;
      const centerY = height / 2;
      const radius = Math.min(width, height) * 0.43;

      vectorscopeContext.fillStyle = "#0b1220";
      vectorscopeContext.fillRect(0, 0, width, height);
      vectorscopeContext.strokeStyle = "#31445c";
      vectorscopeContext.lineWidth = 1;

      [0.33, 0.66, 1].forEach(scale => {
        vectorscopeContext.beginPath();
        vectorscopeContext.arc(centerX, centerY, radius * scale, 0, Math.PI * 2);
        vectorscopeContext.stroke();
      });

      vectorscopeContext.beginPath();
      vectorscopeContext.moveTo(centerX - radius, centerY);
      vectorscopeContext.lineTo(centerX + radius, centerY);
      vectorscopeContext.moveTo(centerX, centerY - radius);
      vectorscopeContext.lineTo(centerX, centerY + radius);
      vectorscopeContext.stroke();

      for (let offset = 0; offset < pixels.length; offset += 4) {
        const red = pixels[offset];
        const green = pixels[offset + 1];
        const blue = pixels[offset + 2];
        const luma = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
        const u = (blue - luma) * 0.565;
        const v = (red - luma) * 0.713;
        const plotX = centerX + (u / 128) * radius;
        const plotY = centerY - (v / 128) * radius;
        const hue = (Math.atan2(v, u) * 180 / Math.PI + 360) % 360;
        vectorscopeContext.fillStyle = `hsla(${hue},85%,65%,0.28)`;
        vectorscopeContext.fillRect(plotX, plotY, 1.4, 1.4);
      }
    }
  }
}
export function VideoScopes({
  stageRef,
  playing,
  visibility,
  onVisibilityChange
}: VideoScopesProps) {
  const histogramRef = useRef<HTMLCanvasElement>(null);
  const waveformRef = useRef<HTMLCanvasElement>(null);
  const vectorscopeRef = useRef<HTMLCanvasElement>(null);
  const sampleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hasFrame, setHasFrame] = useState(false);
  const hasVisibleScope =
    visibility.histogram || visibility.waveform || visibility.vectorscope;

  useEffect(() => {
    if (!hasVisibleScope) {
      return;
    }

    let cancelled = false;
    let animationFrame = 0;
    let lastDrawAt = 0;

    const draw = () => {
      const stage = stageRef.current;
      const candidates = stage
        ? Array.from(
            stage.querySelectorAll<HTMLVideoElement | HTMLImageElement>("video, img")
          ).reverse()
        : [];

      const source = candidates.find(element => {
        if (element.tagName === "VIDEO") {
          return (element as HTMLVideoElement).readyState >= 2;
        }
        const image = element as HTMLImageElement;
        return image.complete && image.naturalWidth > 0;
      });

      if (!source) {
        setHasFrame(false);
        return;
      }

      const sourceWidth = source.tagName === "VIDEO"
        ? (source as HTMLVideoElement).videoWidth
        : (source as HTMLImageElement).naturalWidth;
      const sourceHeight = source.tagName === "VIDEO"
        ? (source as HTMLVideoElement).videoHeight
        : (source as HTMLImageElement).naturalHeight;

      if (!sourceWidth || !sourceHeight) {
        setHasFrame(false);
        return;
      }

      const sampleWidth = 160;
      const sampleHeight = 90;
      if (!sampleCanvasRef.current) {
        sampleCanvasRef.current = document.createElement("canvas");
      }

      const sampleCanvas = sampleCanvasRef.current;
      sampleCanvas.width = sampleWidth;
      sampleCanvas.height = sampleHeight;
      const context = sampleCanvas.getContext("2d", { willReadFrequently: true });
      if (!context) {
        setHasFrame(false);
        return;
      }

      context.fillStyle = "#000";
      context.fillRect(0, 0, sampleWidth, sampleHeight);

      const fit = Math.min(sampleWidth / sourceWidth, sampleHeight / sourceHeight);
      const drawWidth = sourceWidth * fit;
      const drawHeight = sourceHeight * fit;
      const drawX = (sampleWidth - drawWidth) / 2;
      const drawY = (sampleHeight - drawHeight) / 2;

      try {
        const cssFilter = getComputedStyle(source).filter
          .replace(/url\([^)]*\)/g, "")
          .trim();

        context.filter = cssFilter || "none";
        context.drawImage(source, drawX, drawY, drawWidth, drawHeight);
        context.filter = "none";

        const frame = context.getImageData(0, 0, sampleWidth, sampleHeight);
        const matrix = (source.getAttribute("data-scope-color-matrix") || "")
          .trim()
          .split(/\s+/)
          .map(Number);

        if (matrix.length >= 13 && matrix.every(Number.isFinite)) {
          for (let offset = 0; offset < frame.data.length; offset += 4) {
            frame.data[offset] = Math.max(
              0, Math.min(255, frame.data[offset] * matrix[0])
            );
            frame.data[offset + 1] = Math.max(
              0, Math.min(255, frame.data[offset + 1] * matrix[6])
            );
            frame.data[offset + 2] = Math.max(
              0, Math.min(255, frame.data[offset + 2] * matrix[12])
            );
          }
        }

        drawScopes(frame.data, sampleWidth, sampleHeight, {
          histogram: visibility.histogram ? histogramRef.current : null,
          waveform: visibility.waveform ? waveformRef.current : null,
          vectorscope: visibility.vectorscope ? vectorscopeRef.current : null
        });
        setHasFrame(true);
      } catch {
        context.filter = "none";
        setHasFrame(false);
      }
    };

    const tick = (now: number) => {
      if (now - lastDrawAt >= (playing ? 100 : 350)) {
        draw();
        lastDrawAt = now;
      }
      if (!cancelled) {
        animationFrame = window.requestAnimationFrame(tick);
      }
    };

    animationFrame = window.requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(animationFrame);
    };
  }, [
    stageRef,
    playing,
    hasVisibleScope,
    visibility.histogram,
    visibility.waveform,
    visibility.vectorscope
  ]);

  const toggleScope = (scope: keyof VideoScopeVisibility) => {
    onVisibilityChange({ ...visibility, [scope]: !visibility[scope] });
  };

  return (
    <section
      className={`vs-scopes-panel${hasVisibleScope ? "" : " vs-scopes-panel-empty"}`}
      aria-label="Video scopes"
    >
      <div className="vs-scopes-heading">
        <strong>Scopes</strong>
        <span className="vs-scopes-status">
          {!hasVisibleScope
            ? "All scopes hidden"
            : hasFrame
              ? `${playing ? "Live" : "Paused"} · topmost active preview layer`
              : "No readable video or image frame"}
        </span>
        <div className="vs-scopes-toggles" role="group" aria-label="Toggle video scopes">
          <button
            type="button"
            aria-label={`${visibility.histogram ? "Hide" : "Show"} RGB histogram`}
            aria-pressed={visibility.histogram}
            title={`${visibility.histogram ? "Hide" : "Show"} RGB histogram`}
            onClick={() => toggleScope("histogram")}
          >RGB</button>
          <button
            type="button"
            aria-label={`${visibility.waveform ? "Hide" : "Show"} Luma waveform`}
            aria-pressed={visibility.waveform}
            title={`${visibility.waveform ? "Hide" : "Show"} Luma waveform`}
            onClick={() => toggleScope("waveform")}
          >Luma</button>
          <button
            type="button"
            aria-label={`${visibility.vectorscope ? "Hide" : "Show"} Vectorscope`}
            aria-pressed={visibility.vectorscope}
            title={`${visibility.vectorscope ? "Hide" : "Show"} Vectorscope`}
            onClick={() => toggleScope("vectorscope")}
          >Vector</button>
        </div>
      </div>
      <div className="vs-scopes-grid">
        {visibility.histogram && (
          <div className="vs-scope">
            <span>RGB histogram</span>
            <canvas ref={histogramRef} width={256} height={96} aria-label="RGB histogram"/>
          </div>
        )}
        {visibility.waveform && (
          <div className="vs-scope">
            <span>Luma waveform</span>
            <canvas ref={waveformRef} width={256} height={96} aria-label="Luma waveform"/>
          </div>
        )}
        {visibility.vectorscope && (
          <div className="vs-scope vs-scope-vector">
            <span>Vectorscope</span>
            <canvas ref={vectorscopeRef} width={128} height={96} aria-label="Vectorscope"/>
          </div>
        )}
      </div>
    </section>
  );
}
