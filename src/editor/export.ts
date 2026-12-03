import { GIFEncoder, applyPalette, quantize } from "gifenc";

export type ExportFormat = "png" | "webp" | "gif" | "ico";

const WIDTH = 1200;
const HEIGHT = 800;

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  link.click();

  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function svgToCanvas(svgMarkup: string): Promise<HTMLCanvasElement> {
  const svgBlob = new Blob([svgMarkup], {
    type: "image/svg+xml;charset=utf-8",
  });

  const url = URL.createObjectURL(svgBlob);

  try {
    const image = new Image();

    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("Could not render SVG for export."));
      image.src = url;
    });

    const canvas = document.createElement("canvas");
    canvas.width = WIDTH;
    canvas.height = HEIGHT;

    const context = canvas.getContext("2d");

    if (!context) {
      throw new Error("Canvas 2D context is unavailable.");
    }

    // Match the white artboard shown in the editor.
    context.fillStyle = "#FFFFFF";
    context.fillRect(0, 0, WIDTH, HEIGHT);
    context.drawImage(image, 0, 0, WIDTH, HEIGHT);

    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error(`Could not create ${type} image.`));
      },
      type,
      quality
    );
  });
}

async function exportIco(canvas: HTMLCanvasElement) {
  const iconCanvas = document.createElement("canvas");
  iconCanvas.width = 256;
  iconCanvas.height = 256;

  const context = iconCanvas.getContext("2d");
  if (!context) throw new Error("Could not create ICO canvas.");

  context.clearRect(0, 0, 256, 256);

  const scale = Math.min(256 / canvas.width, 256 / canvas.height);
  const width = Math.round(canvas.width * scale);
  const height = Math.round(canvas.height * scale);

  context.drawImage(
    canvas,
    Math.round((256 - width) / 2),
    Math.round((256 - height) / 2),
    width,
    height
  );

  const png = await canvasToBlob(iconCanvas, "image/png");
  const pngBytes = new Uint8Array(await png.arrayBuffer());

  // ICO directory header + one PNG-backed 256 x 256 icon entry.
  const ico = new Uint8Array(22 + pngBytes.length);
  const view = new DataView(ico.buffer);

  view.setUint16(0, 0, true);      // Reserved
  view.setUint16(2, 1, true);      // Icon resource
  view.setUint16(4, 1, true);      // One image

  ico[6] = 0;                      // 256px width
  ico[7] = 0;                      // 256px height
  ico[8] = 0;                      // Palette colors
  ico[9] = 0;                      // Reserved

  view.setUint16(10, 1, true);     // Color planes
  view.setUint16(12, 32, true);    // Bits per pixel
  view.setUint32(14, pngBytes.length, true);
  view.setUint32(18, 22, true);    // Image offset

  ico.set(pngBytes, 22);

  downloadBlob(
    new Blob([ico], { type: "image/x-icon" }),
    "katz-studio-icon.ico"
  );
}

async function exportGif(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not read canvas pixels.");

  const imageData = context.getImageData(0, 0, WIDTH, HEIGHT);

  const palette = quantize(imageData.data, 256);
  const indexedPixels = applyPalette(imageData.data, palette);

  const gif = GIFEncoder();

  gif.writeFrame(indexedPixels, WIDTH, HEIGHT, {
    palette,
    delay: 0,
    repeat: 0,
  });

  gif.finish();

  const bytes = gif.bytes();
  const buffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;

  downloadBlob(
    new Blob([buffer], { type: "image/gif" }),
    "katz-studio-design.gif"
  );
}

export async function exportDocumentImage(
  svgMarkup: string,
  format: ExportFormat
): Promise<void> {
  const canvas = await svgToCanvas(svgMarkup);

  switch (format) {
    case "png": {
      downloadBlob(
        await canvasToBlob(canvas, "image/png"),
        "katz-studio-design.png"
      );
      break;
    }

    case "webp": {
      downloadBlob(
        await canvasToBlob(canvas, "image/webp", 0.92),
        "katz-studio-design.webp"
      );
      break;
    }

    case "gif": {
      await exportGif(canvas);
      break;
    }

    case "ico": {
      await exportIco(canvas);
      break;
    }
  }
}
