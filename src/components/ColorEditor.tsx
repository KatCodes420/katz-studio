import { useState } from "react";
import {
  cmykToRgb,
  hexToRgb,
  normalizeHex,
  rgbToCmyk,
  rgbToHex,
} from "../editor/color";

interface Props {
  color: string;
  onChange: (color: string) => void;
}

export default function ColorEditor({ color, onChange }: Props) {
  const rgb = hexToRgb(color);
  const cmyk = rgbToCmyk(rgb);

  const [hexDraftState, setHexDraftState] = useState({
    color,
    value: normalizeHex(color) ?? "#000000",
  });
  const hexDraft =
    hexDraftState.color === color
      ? hexDraftState.value
      : normalizeHex(color) ?? "#000000";

  function updateRgb(channel: "r" | "g" | "b", value: number) {
    onChange(rgbToHex({
      ...rgb,
      [channel]: Math.max(0, Math.min(255, value)),
    }));
  }

  function updateCmyk(channel: "c" | "m" | "y" | "k", value: number) {
    onChange(rgbToHex(cmykToRgb({
      ...cmyk,
      [channel]: Math.max(0, Math.min(100, value)),
    })));
  }

  function field(
    name: string,
    value: number,
    max: number,
    callback: (v: number) => void
  ) {
    return (
      <label className="color-channel" key={name}>
        <span>{name}</span>
        <input
          type="number"
          min="0"
          max={max}
          value={value}
          onChange={(e) => {
            const v = Number(e.currentTarget.value);
            if (Number.isFinite(v)) callback(v);
          }}
        />
      </label>
    );
  }

  return (
    <div className="color-editor">
      <label className="property-field hex-field">
        <span>HEX</span>
        <input
          type="text"
          maxLength={7}
          spellCheck={false}
          value={hexDraft}
          onChange={(e) => {
            const value = e.currentTarget.value;
            setHexDraftState({ color, value });
            const normalized = normalizeHex(value);
            if (normalized) onChange(normalized);
          }}
          onBlur={() => setHexDraftState({ color, value: normalizeHex(color) ?? "#000000" })}
        />
      </label>

      <div className="color-format-heading">
        <span>RGB</span><span>0–255</span>
      </div>

      <div className="color-channel-grid rgb-grid">
        {field("R", rgb.r, 255, (v) => updateRgb("r", v))}
        {field("G", rgb.g, 255, (v) => updateRgb("g", v))}
        {field("B", rgb.b, 255, (v) => updateRgb("b", v))}
      </div>

      <div className="color-format-heading">
        <span>CMYK</span><span>0–100%</span>
      </div>

      <div className="color-channel-grid cmyk-grid">
        {field("C", cmyk.c, 100, (v) => updateCmyk("c", v))}
        {field("M", cmyk.m, 100, (v) => updateCmyk("m", v))}
        {field("Y", cmyk.y, 100, (v) => updateCmyk("y", v))}
        {field("K", cmyk.k, 100, (v) => updateCmyk("k", v))}
      </div>
    </div>
  );
}
