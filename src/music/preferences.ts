export type MusicAudioLatencyMode = "interactive" | "balanced" | "playback";
export type MusicExportSampleRate = 44100 | 48000 | 96000;

export type MusicStudioPreferences = {
  latencyMode: MusicAudioLatencyMode;
  exportSampleRate: MusicExportSampleRate;
};

export const DEFAULT_MUSIC_PREFERENCES: MusicStudioPreferences = {
  latencyMode: "interactive",
  exportSampleRate: 44100,
};

export function parseMusicStudioPreferences(
  serialized: string | null,
): MusicStudioPreferences {
  if (!serialized) return { ...DEFAULT_MUSIC_PREFERENCES };

  try {
    const value: unknown = JSON.parse(serialized);
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return { ...DEFAULT_MUSIC_PREFERENCES };
    }

    const raw = value as Record<string, unknown>;
    return {
      latencyMode:
        raw.latencyMode === "balanced" || raw.latencyMode === "playback"
          ? raw.latencyMode
          : "interactive",
      exportSampleRate: raw.exportSampleRate === 96000 ? 96000 : raw.exportSampleRate === 48000 ? 48000 : 44100,
    };
  } catch {
    return { ...DEFAULT_MUSIC_PREFERENCES };
  }
}
