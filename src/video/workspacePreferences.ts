export const VIDEO_WORKSPACE_PREFERENCES_KEY =
  "katz-studio.video.workspace-preferences.v1";

export type VideoScopeVisibility = {
  histogram: boolean;
  waveform: boolean;
  vectorscope: boolean;
};

export type VideoWorkspacePreferences = {
  previewZoom: number;
  timelineHeight: number;
  scopes: VideoScopeVisibility;
};

export const DEFAULT_VIDEO_WORKSPACE_PREFERENCES: VideoWorkspacePreferences = {
  previewZoom: 100,
  timelineHeight: 280,
  scopes: {
    histogram: false,
    waveform: false,
    vectorscope: false
  }
};

type PreferenceStorage = Pick<Storage, "getItem" | "setItem">;

function getBrowserStorage(): PreferenceStorage | undefined {
  try {
    return typeof window === "undefined" ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}

export function normalizeVideoWorkspacePreferences(
  value: unknown
): VideoWorkspacePreferences {
  const values =
    typeof value === "object" && value !== null
      ? value as Record<string, unknown>
      : {};

  const rawZoom =
    typeof values.previewZoom === "number" &&
    Number.isFinite(values.previewZoom)
      ? values.previewZoom
      : DEFAULT_VIDEO_WORKSPACE_PREFERENCES.previewZoom;

  const rawHeight =
    typeof values.timelineHeight === "number" &&
    Number.isFinite(values.timelineHeight)
      ? values.timelineHeight
      : DEFAULT_VIDEO_WORKSPACE_PREFERENCES.timelineHeight;

  const rawScopes =
    typeof values.scopes === "object" && values.scopes !== null
      ? values.scopes as Record<string, unknown>
      : {};

  return {
    previewZoom: Math.min(
      200,
      Math.max(25, Math.round(rawZoom / 25) * 25)
    ),
    timelineHeight: Math.min(4000, Math.max(190, Math.round(rawHeight))),
    scopes: {
      histogram: typeof rawScopes.histogram === "boolean"
        ? rawScopes.histogram
        : DEFAULT_VIDEO_WORKSPACE_PREFERENCES.scopes.histogram,
      waveform: typeof rawScopes.waveform === "boolean"
        ? rawScopes.waveform
        : DEFAULT_VIDEO_WORKSPACE_PREFERENCES.scopes.waveform,
      vectorscope: typeof rawScopes.vectorscope === "boolean"
        ? rawScopes.vectorscope
        : DEFAULT_VIDEO_WORKSPACE_PREFERENCES.scopes.vectorscope
    }
  };
}

export function readVideoWorkspacePreferences(
  storage?: PreferenceStorage
): VideoWorkspacePreferences {
  try {
    const target = storage ?? getBrowserStorage();
    if (!target) return { ...DEFAULT_VIDEO_WORKSPACE_PREFERENCES };

    const stored = target.getItem(VIDEO_WORKSPACE_PREFERENCES_KEY);
    if (!stored) return { ...DEFAULT_VIDEO_WORKSPACE_PREFERENCES };

    return normalizeVideoWorkspacePreferences(JSON.parse(stored));
  } catch {
    return { ...DEFAULT_VIDEO_WORKSPACE_PREFERENCES };
  }
}

export function saveVideoWorkspacePreferences(
  preferences: VideoWorkspacePreferences,
  storage?: PreferenceStorage
): boolean {
  try {
    const target = storage ?? getBrowserStorage();
    if (!target) return false;

    const normalized = normalizeVideoWorkspacePreferences(preferences);
    target.setItem(
      VIDEO_WORKSPACE_PREFERENCES_KEY,
      JSON.stringify(normalized)
    );
    return true;
  } catch {
    return false;
  }
}

export function clampVideoTimelineHeight(
  height: number,
  availableHeight?: number
): number {
  const safeHeight = Number.isFinite(height)
    ? Math.round(height)
    : DEFAULT_VIDEO_WORKSPACE_PREFERENCES.timelineHeight;

  const normalized = Math.min(4000, Math.max(190, safeHeight));

  if (
    typeof availableHeight !== "number" ||
    !Number.isFinite(availableHeight) ||
    availableHeight <= 0
  ) {
    return normalized;
  }

  const maxHeight = Math.max(190, availableHeight - 188);
  return Math.min(maxHeight, normalized);
}
