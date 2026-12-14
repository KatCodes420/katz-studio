export const STUDIO_MODULES = [
  {
    id: "drawing",
    label: "Drawing",
    description: "Vector drawing, illustration and layer editing.",
  },
  {
    id: "animating",
    label: "2D Animation",
    description: "Traditional 2D cels, character rigs and animation.",
  },
  {
    id: "video",
    label: "Video",
    description: "Video editing, timelines and media processing.",
  },
  {
    id: "music",
    label: "Music",
    description: "Music production, instruments and audio editing.",
  },
] as const;

export type StudioModuleId = typeof STUDIO_MODULES[number]["id"];
export type StudioModuleSettings = Record<StudioModuleId, boolean>;

export const DEFAULT_STUDIO_MODULE_SETTINGS: StudioModuleSettings = {
  drawing: true,
  animating: true,
  video: true,
  music: true,
};

export function normalizeStudioModuleSettings(
  value: unknown,
): StudioModuleSettings {
  const source = value && typeof value === "object"
    ? value as Record<string, unknown>
    : {};

  const settings: StudioModuleSettings = {
    drawing: typeof source.drawing === "boolean" ? source.drawing : true,
    animating: typeof source.animating === "boolean" ? source.animating : true,
    video: typeof source.video === "boolean" ? source.video : true,
    music: typeof source.music === "boolean" ? source.music : true,
  };

  // KatZ Studio must always retain at least one usable workspace.
  if (!Object.values(settings).some(Boolean)) {
    return { ...DEFAULT_STUDIO_MODULE_SETTINGS };
  }

  return settings;
}

export function getFirstEnabledWorkspace(
  settings: StudioModuleSettings,
): StudioModuleId {
  return STUDIO_MODULES.find(module => settings[module.id])?.id ?? "drawing";
}

export function setStudioModuleEnabled(
  settings: StudioModuleSettings,
  moduleId: StudioModuleId,
  enabled: boolean,
): StudioModuleSettings {
  if (typeof enabled !== "boolean" || settings[moduleId] === enabled) {
    return settings;
  }

  const next = { ...settings, [moduleId]: enabled };

  // Keep the application usable: never disable the final workspace.
  if (!Object.values(next).some(Boolean)) {
    return settings;
  }

  return next;
}
