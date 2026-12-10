export type ColorCorrectionSettings = {
  exposure?: number;
  temperature?: number;
  tint?: number;
};

export type ColorCorrectionGains = {
  red: number;
  green: number;
  blue: number;
};

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, Number.isFinite(value) ? value : 0));

export function colorCorrectionGains(
  settings: ColorCorrectionSettings = {}
): ColorCorrectionGains {
  const exposure = clamp(settings.exposure ?? 0, -5, 5);
  const temperature = clamp(settings.temperature ?? 0, -100, 100) / 100;
  const tint = clamp(settings.tint ?? 0, -100, 100) / 100;
  const exposureGain = Math.pow(2, exposure);

  return {
    red: exposureGain * (1 + temperature * 0.2 + tint * 0.12),
    green: exposureGain * (1 - tint * 0.24),
    blue: exposureGain * (1 - temperature * 0.2 + tint * 0.12)
  };
}

export function combineColorCorrectionGains(
  layers: ColorCorrectionSettings[]
): ColorCorrectionGains {
  return layers.reduce<ColorCorrectionGains>(
    (combined, layer) => {
      const next = colorCorrectionGains(layer);
      return {
        red: combined.red * next.red,
        green: combined.green * next.green,
        blue: combined.blue * next.blue
      };
    },
    { red: 1, green: 1, blue: 1 }
  );
}

export function colorCorrectionMatrixValues(
  gains: ColorCorrectionGains
): string {
  const value = (number: number) =>
    (Number.isFinite(number) ? number : 1).toFixed(6);

  return [
    value(gains.red), "0", "0", "0", "0",
    "0", value(gains.green), "0", "0", "0",
    "0", "0", value(gains.blue), "0", "0",
    "0", "0", "0", "1", "0"
  ].join(" ");
}

export function correctRgb(
  red: number,
  green: number,
  blue: number,
  settings: ColorCorrectionSettings
): [number, number, number] {
  const gains = colorCorrectionGains(settings);
  const byte = (value: number) =>
    Math.max(0, Math.min(255, Math.round(value)));

  return [
    byte(red * gains.red),
    byte(green * gains.green),
    byte(blue * gains.blue)
  ];
}
