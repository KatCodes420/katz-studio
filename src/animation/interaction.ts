export type ResizeHandle =
  | "resize-corner"
  | "resize-left"
  | "resize-right"
  | "resize-top"
  | "resize-bottom";

export type ResizeStart = {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
};

export type ResizedTransform = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export function calculateResizeTransform(
  start: ResizeStart,
  localX: number,
  localY: number,
  handle: ResizeHandle
): ResizedTransform {
  const minimum = 12;
  let { x, y } = start;
  let width = start.width;
  let height = start.height;

  const radians = start.rotation * Math.PI / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);

  if (handle === "resize-corner") {
    const ratio = start.width / Math.max(1, start.height);
    const requestedWidth = Math.max(1, localX);
    const requestedHeight = Math.max(1, localY);

    // Project the pointer position onto the original aspect-ratio line.
    const projectedWidth =
      (requestedWidth + requestedHeight / ratio) /
      (1 + 1 / (ratio * ratio));

    width = Math.max(minimum, projectedWidth);
    height = width / ratio;
  } else if (handle === "resize-right") {
    width = Math.max(minimum, localX);
  } else if (handle === "resize-left") {
    width = Math.max(minimum, start.width - localX);
    const shift = start.width - width;
    x += cosine * shift;
    y += sine * shift;
  } else if (handle === "resize-bottom") {
    height = Math.max(minimum, localY);
  } else if (handle === "resize-top") {
    height = Math.max(minimum, start.height - localY);
    const shift = start.height - height;
    x -= sine * shift;
    y += cosine * shift;
  }

  return { x, y, width, height };
}
