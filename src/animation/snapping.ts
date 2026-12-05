export type SnapObject = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
};

export type SnapGuides = {
  vertical: number | null;
  horizontal: number | null;
};

export type SnapPositionResult = {
  x: number;
  y: number;
  guides: SnapGuides;
};

type Bounds = {
  left: number;
  right: number;
  top: number;
  bottom: number;
  centerX: number;
  centerY: number;
};

export function snapRotationToRightAngle(
  degrees: number,
  tolerance = 4
): number {
  const nearest = Math.round(degrees / 90) * 90;
  const difference =
    ((degrees - nearest + 180) % 360 + 360) % 360 - 180;

  if (Math.abs(difference) > tolerance) return degrees;

  const normalizedNearest =
    ((nearest + 180) % 360 + 360) % 360 - 180;

  if (Math.abs(normalizedNearest + 180) < 0.0001 && nearest > 0) {
    return 180;
  }

  return normalizedNearest;
}

export function getAnimationBounds(object: SnapObject): Bounds {
  const radians = object.rotation * Math.PI / 180;
  const cosine = Math.abs(Math.cos(radians));
  const sine = Math.abs(Math.sin(radians));
  const centerX = object.x + object.width / 2;
  const centerY = object.y + object.height / 2;
  const halfWidth =
    (cosine * object.width + sine * object.height) / 2;
  const halfHeight =
    (sine * object.width + cosine * object.height) / 2;

  return {
    left: centerX - halfWidth,
    right: centerX + halfWidth,
    top: centerY - halfHeight,
    bottom: centerY + halfHeight,
    centerX,
    centerY
  };
}

function nearestCorrection(
  features: number[],
  targets: number[],
  tolerance: number
): { delta: number; guide: number } | null {
  let best: { delta: number; guide: number; distance: number } | null = null;

  for (const feature of features) {
    for (const target of targets) {
      const delta = target - feature;
      const distance = Math.abs(delta);

      if (
        distance <= tolerance &&
        (!best || distance < best.distance)
      ) {
        best = { delta, guide: target, distance };
      }
    }
  }

  return best;
}

export function snapAnimationPosition(options: {
  object: SnapObject;
  others: SnapObject[];
  canvasWidth: number;
  canvasHeight: number;
  tolerance: number;
  gridSize?: number;
}): SnapPositionResult {
  const {
    object,
    others,
    canvasWidth,
    canvasHeight,
    tolerance
  } = options;
  const gridSize = Math.max(1, options.gridSize || 40);

  const bounds = getAnimationBounds(object);
  const otherBounds = others
    .filter(other => other.id !== object.id)
    .map(getAnimationBounds);

  const targetX = [
    0, canvasWidth / 2, canvasWidth,
    ...otherBounds.flatMap(item => [
      item.left, item.centerX, item.right
    ])
  ];

  const targetY = [
    0, canvasHeight / 2, canvasHeight,
    ...otherBounds.flatMap(item => [
      item.top, item.centerY, item.bottom
    ])
  ];

  const horizontal = nearestCorrection(
    [bounds.left, bounds.centerX, bounds.right],
    targetX,
    tolerance
  );

  const vertical = nearestCorrection(
    [bounds.top, bounds.centerY, bounds.bottom],
    targetY,
    tolerance
  );

  let x = object.x;
  let y = object.y;
  let verticalGuide: number | null = null;
  let horizontalGuide: number | null = null;

  if (horizontal) {
    x += horizontal.delta;
    verticalGuide = horizontal.guide;
  } else {
    const gridTarget = Math.round(bounds.left / gridSize) * gridSize;
    if (Math.abs(gridTarget - bounds.left) <= tolerance) {
      x += gridTarget - bounds.left;
      verticalGuide = gridTarget;
    }
  }

  if (vertical) {
    y += vertical.delta;
    horizontalGuide = vertical.guide;
  } else {
    const gridTarget = Math.round(bounds.top / gridSize) * gridSize;
    if (Math.abs(gridTarget - bounds.top) <= tolerance) {
      y += gridTarget - bounds.top;
      horizontalGuide = gridTarget;
    }
  }

  return {
    x,
    y,
    guides: {
      vertical: verticalGuide,
      horizontal: horizontalGuide
    }
  };
}
