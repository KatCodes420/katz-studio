import type {
  FillGradient,
  GradientType,
} from "../editor/types";

import {
  createDefaultFillGradient,
  normalizeFillGradient,
  MAX_GRADIENT_STOPS,
} from "../editor/gradient";

interface Props {
  gradient?: FillGradient;
  baseColor: string;
  disabled?: boolean;
  onChange: (gradient: FillGradient | undefined) => void;
}

function createStopId(): string {
  return `gradient-stop-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

export default function GradientEditor({
  gradient,
  baseColor,
  disabled = false,
  onChange,
}: Props) {
  function commit(next: FillGradient) {
    const normalized = normalizeFillGradient(next);
    if (normalized) onChange(normalized);
  }

  function changeType(value: string) {
    if (value === "solid") {
      onChange(undefined);
      return;
    }

    if (value === "linear" || value === "radial") {
      onChange(
        createDefaultFillGradient(value as GradientType, baseColor)
      );
    }
  }

  function updateStop(
    stopId: string,
    patch: Partial<FillGradient["stops"][number]>
  ) {
    if (!gradient) return;

    commit({
      ...gradient,
      stops: gradient.stops.map((stop) =>
        stop.id === stopId ? { ...stop, ...patch } : stop
      ),
    });
  }

  function addStop() {
    if (!gradient || gradient.stops.length >= MAX_GRADIENT_STOPS) {
      return;
    }

    const ordered = [...gradient.stops].sort(
      (a, b) => a.offset - b.offset
    );

    const last = ordered[ordered.length - 1];
    const previous = ordered[ordered.length - 2];
    const offset = Math.round((previous.offset + last.offset) / 2);

    commit({
      ...gradient,
      stops: [
        ...gradient.stops,
        {
          id: createStopId(),
          color: last.color,
          offset,
        },
      ],
    });
  }

  function removeStop(stopId: string) {
    if (!gradient || gradient.stops.length <= 2) return;

    commit({
      ...gradient,
      stops: gradient.stops.filter((stop) => stop.id !== stopId),
    });
  }

  return (
    <div className="gradient-editor">
      <label className="property-field">
        <span>Fill type</span>
        <select
          className="gradient-select"
          value={gradient?.type ?? "solid"}
          disabled={disabled}
          onChange={(event) => changeType(event.currentTarget.value)}
          aria-label="Fill type"
        >
          <option value="solid">Solid color</option>
          <option value="linear">Linear gradient</option>
          <option value="radial">Radial gradient</option>
        </select>
      </label>

      {!gradient && (
        <p className="muted-copy">
          Select Linear or Radial to apply a gradient to the selected object.
        </p>
      )}

      {gradient && (
        <>
          {gradient.type === "linear" && (
            <label className="property-field">
              <span>Gradient angle · {gradient.angle}°</span>
              <input
                type="range"
                min="0"
                max="359"
                step="1"
                value={gradient.angle}
                disabled={disabled}
                onChange={(event) =>
                  commit({
                    ...gradient,
                    angle: Number(event.currentTarget.value),
                  })
                }
              />
            </label>
          )}

          {gradient.type === "radial" && (
            <>
              <label className="property-field">
                <span>Center X · {gradient.centerX}%</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  value={gradient.centerX}
                  disabled={disabled}
                  onChange={(event) =>
                    commit({
                      ...gradient,
                      centerX: Number(event.currentTarget.value),
                    })
                  }
                />
              </label>

              <label className="property-field">
                <span>Center Y · {gradient.centerY}%</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  value={gradient.centerY}
                  disabled={disabled}
                  onChange={(event) =>
                    commit({
                      ...gradient,
                      centerY: Number(event.currentTarget.value),
                    })
                  }
                />
              </label>

              <label className="property-field">
                <span>Radius · {gradient.radius}%</span>
                <input
                  type="range"
                  min="1"
                  max="100"
                  step="1"
                  value={gradient.radius}
                  disabled={disabled}
                  onChange={(event) =>
                    commit({
                      ...gradient,
                      radius: Number(event.currentTarget.value),
                    })
                  }
                />
              </label>
            </>
          )}

          <div className="gradient-stops-heading">
            <span>Color stops</span>
            <span>{gradient.stops.length}/{MAX_GRADIENT_STOPS}</span>
          </div>

          {gradient.stops.map((stop, index) => (
            <div className="gradient-stop" key={stop.id}>
              <div className="gradient-stop-color">
                <input
                  type="color"
                  value={stop.color}
                  disabled={disabled}
                  aria-label={`Gradient stop ${index + 1} color`}
                  onChange={(event) =>
                    updateStop(stop.id, {
                      color: event.currentTarget.value,
                    })
                  }
                />
                <span>{stop.color.toUpperCase()}</span>
              </div>

              <label className="gradient-stop-position">
                <span>{Math.round(stop.offset)}%</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="1"
                  value={stop.offset}
                  disabled={disabled}
                  aria-label={`Gradient stop ${index + 1} position`}
                  onChange={(event) =>
                    updateStop(stop.id, {
                      offset: Number(event.currentTarget.value),
                    })
                  }
                />
              </label>

              <button
                type="button"
                className="gradient-stop-remove"
                disabled={disabled || gradient.stops.length <= 2}
                title="Remove color stop"
                aria-label={`Remove gradient stop ${index + 1}`}
                onClick={() => removeStop(stop.id)}
              >
                ×
              </button>
            </div>
          ))}

          <button
            type="button"
            className="gradient-add-stop"
            disabled={disabled || gradient.stops.length >= MAX_GRADIENT_STOPS}
            onClick={addStop}
          >
            + Add color stop
          </button>
        </>
      )}
    </div>
  );
}
