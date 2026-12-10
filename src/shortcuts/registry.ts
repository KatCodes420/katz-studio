export type ShortcutWorkspace = "drawing" | "animating" | "video" | "music";
export type ShortcutScope = ShortcutWorkspace | "global";
export type ShortcutModifier = "mod" | "shift" | "alt";

export type ShortcutDefinition = {
  id: string;
  action: string;
  description: string;
  scope: ShortcutScope;
  category: string;
  context?: string;
  keys: readonly string[];
  modifiers?: readonly ShortcutModifier[];
  keywords?: string;
  palette?: boolean;
};

export type ShortcutEventLike = {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
};

export const SHORTCUT_REGISTRY: readonly ShortcutDefinition[] = [
  {
    id: "command-center.open",
    action: "Open Command Center",
    description: "Search commands, tools and workspaces",
    scope: "global",
    category: "Application",
    keys: ["k"],
    modifiers: ["mod"],
    keywords: "search palette commands discovery",
  },

  // Drawing Studio
  ...([
    ["select", "Free Transform", "v", "move resize rotate"],
    ["marquee", "Marquee Select", "m", "selection rectangle"],
    ["lasso", "Lasso Select", "l", "freeform selection"],
    ["magic-wand", "Magic Wand", "g", "select similar color"],
    ["eyedropper", "Eyedropper", "i", "pick sample color"],
    ["rectangle", "Rectangle Tool", "r", "shape square"],
    ["ellipse", "Ellipse Tool", "o", "shape circle"],
    ["freehand", "Freehand Brush", "p", "draw paint pencil"],
    ["eraser", "Eraser", "e", "erase remove"],
    ["warp", "Warp Brush", "w", "distort transform"],
    ["text", "Text Tool", "t", "type lettering"],
  ] as const).map(([id, action, key, keywords]) => ({
    id: `drawing.tool.${id}`,
    action,
    description: `Activate ${action}`,
    scope: "drawing" as const,
    category: "Drawing Tools",
    keys: [key],
    keywords,
  })),
  {
    id: "drawing.pan",
    action: "Pan Canvas",
    palette: false,
    description: "Hold Space while dragging to pan",
    scope: "drawing",
    category: "Drawing Tools",
    keys: ["space"],
  },
  {
    id: "drawing.undo",
    action: "Undo",
    description: "Undo the last Drawing change",
    scope: "drawing",
    category: "History",
    keys: ["z"],
    modifiers: ["mod"],
  },
  {
    id: "drawing.redo",
    action: "Redo",
    description: "Redo the last undone Drawing change",
    scope: "drawing",
    category: "History",
    keys: ["z"],
    modifiers: ["mod", "shift"],
  },
  {
    id: "drawing.redo-y",
    action: "Redo",
    description: "Alternative redo shortcut",
    scope: "drawing",
    category: "History",
    keys: ["y"],
    modifiers: ["mod"],
  },
  {
    id: "drawing.select-all",
    action: "Select All",
    description: "Select all unlocked canvas objects",
    scope: "drawing",
    category: "Editing",
    keys: ["a"],
    modifiers: ["mod"],
  },
  {
    id: "drawing.copy",
    action: "Copy",
    description: "Copy selected canvas objects",
    scope: "drawing",
    category: "Editing",
    keys: ["c"],
    modifiers: ["mod"],
  },
  {
    id: "drawing.paste",
    action: "Paste",
    description: "Paste copied canvas objects",
    scope: "drawing",
    category: "Editing",
    keys: ["v"],
    modifiers: ["mod"],
  },
  {
    id: "drawing.duplicate",
    action: "Duplicate",
    description: "Duplicate selected canvas objects",
    scope: "drawing",
    category: "Editing",
    keys: ["d"],
    modifiers: ["mod"],
  },
  {
    id: "drawing.delete",
    action: "Delete Selection",
    description: "Remove selected canvas objects",
    scope: "drawing",
    category: "Editing",
    keys: ["delete", "backspace"],
  },
  {
    id: "drawing.nudge",
    action: "Nudge Selection",
    palette: false,
    description: "Move selection one pixel; hold Shift for ten",
    scope: "drawing",
    category: "Editing",
    keys: ["arrowup", "arrowdown", "arrowleft", "arrowright"],
  },

  // Animation Studio
  {
    id: "animation.undo",
    action: "Undo",
    description: "Undo the last animation change",
    scope: "animating",
    category: "History",
    keys: ["z"],
    modifiers: ["mod"],
  },
  {
    id: "animation.redo",
    action: "Redo",
    description: "Redo the last undone animation change",
    scope: "animating",
    category: "History",
    keys: ["z"],
    modifiers: ["mod", "shift"],
  },
  {
    id: "animation.redo-y",
    action: "Redo",
    description: "Alternative redo shortcut",
    scope: "animating",
    category: "History",
    keys: ["y"],
    modifiers: ["mod"],
  },
  {
    id: "animation.duplicate",
    action: "Duplicate Object",
    description: "Duplicate the selected animation object",
    scope: "animating",
    category: "Editing",
    keys: ["d"],
    modifiers: ["mod"],
  },
  {
    id: "animation.delete",
    action: "Delete Object",
    description: "Delete the selected animation object",
    scope: "animating",
    category: "Editing",
    keys: ["delete", "backspace"],
  },

  // Video Studio
  {
    id: "video.undo",
    action: "Undo",
    description: "Undo the last timeline edit",
    scope: "video",
    category: "History",
    keys: ["z"],
    modifiers: ["mod"],
  },
  {
    id: "video.redo",
    action: "Redo",
    description: "Redo the last timeline edit",
    scope: "video",
    category: "History",
    keys: ["z"],
    modifiers: ["mod", "shift"],
  },
  {
    id: "video.redo-y",
    action: "Redo",
    description: "Alternative redo shortcut",
    scope: "video",
    category: "History",
    keys: ["y"],
    modifiers: ["mod"],
  },
  {
    id: "video.group",
    action: "Group Clips",
    description: "Group the selected Video timeline clips",
    scope: "video",
    category: "Timeline",
    keys: [],
  },
  {
    id: "video.ungroup",
    action: "Ungroup Clips",
    description: "Remove grouping from the selected Video clips",
    scope: "video",
    category: "Timeline",
    keys: [],
  },
  {
    id: "video.copy",
    action: "Copy Clip",
    description: "Copy the selected timeline clip",
    scope: "video",
    category: "Timeline",
    keys: ["c"],
    modifiers: ["mod"],
  },
  {
    id: "video.cut",
    action: "Cut Clip",
    description: "Cut the selected timeline clips to the clipboard",
    scope: "video",
    category: "Timeline",
    keys: ["x"],
    modifiers: ["mod"],
  },
  {
    id: "video.paste",
    action: "Paste Clip",
    description: "Paste a timeline clip",
    scope: "video",
    category: "Timeline",
    keys: ["v"],
    modifiers: ["mod"],
  },
  {
    id: "video.playback",
    action: "Toggle Playback",
    description: "Start or stop timeline playback",
    scope: "video",
    category: "Timeline",
    keys: ["space"],
  },
  {
    id: "video.split",
    action: "Split Clip",
    description: "Split the selected clip at the playhead",
    scope: "video",
    category: "Timeline",
    keys: ["s"],
  },
  {
    id: "video.snap",
    action: "Toggle Snapping",
    description: "Enable or disable timeline snapping",
    scope: "video",
    category: "Timeline",
    keys: ["n"],
  },
  {
    id: "video.ripple",
    action: "Toggle Ripple Editing",
    description: "Enable or disable ripple editing",
    scope: "video",
    category: "Timeline",
    keys: ["r"],
  },
  {
    id: "video.delete",
    action: "Delete Clip",
    description: "Delete the selected timeline clip",
    scope: "video",
    category: "Timeline",
    keys: ["delete", "backspace"],
  },
  {
    id: "video.ripple-delete",
    action: "Ripple Delete",
    description: "Delete and close the resulting timeline gap",
    scope: "video",
    category: "Timeline",
    keys: ["delete", "backspace"],
    modifiers: ["shift"],
  },
  {
    id: "video.previous-frame",
    action: "Previous Frame",
    description: "Move the playhead back one frame; hold Shift for ten",
    scope: "video",
    category: "Timeline",
    keys: ["arrowleft"],
  },
  {
    id: "video.next-frame",
    action: "Next Frame",
    description: "Move the playhead forward one frame; hold Shift for ten",
    scope: "video",
    category: "Timeline",
    keys: ["arrowright"],
  },

  // Music Studio
  {
    id: "music.undo",
    action: "Undo",
    description: "Undo the last Music Studio change",
    scope: "music",
    category: "History",
    keys: ["z"],
    modifiers: ["mod"],
  },
  {
    id: "music.redo",
    action: "Redo",
    description: "Redo the last Music Studio change",
    scope: "music",
    category: "History",
    keys: ["z"],
    modifiers: ["mod", "shift"],
  },
  {
    id: "music.redo-y",
    action: "Redo",
    description: "Alternative redo shortcut",
    scope: "music",
    category: "History",
    keys: ["y"],
    modifiers: ["mod"],
  },
  {
    id: "music.copy",
    action: "Copy Clip",
    description: "Copy the selected arrangement clip",
    scope: "music",
    category: "Arrangement",
    context: "arrangement",
    keys: ["c"],
    modifiers: ["mod"],
  },
  {
    id: "music.paste",
    action: "Paste Clip",
    description: "Paste the copied arrangement clip",
    scope: "music",
    category: "Arrangement",
    context: "arrangement",
    keys: ["v"],
    modifiers: ["mod"],
  },
  {
    id: "music.piano.copy",
    action: "Copy Piano Roll Notes",
    description: "Copy selected MIDI notes from the Piano Roll",
    scope: "music",
    category: "Piano Roll",
    context: "piano-roll",
    keys: ["c"],
    modifiers: ["mod"],
    keywords: "midi notes clipboard piano melody",
  },
  {
    id: "music.piano.paste",
    action: "Paste Piano Roll Notes",
    description: "Paste copied MIDI notes after the current note group",
    scope: "music",
    category: "Piano Roll",
    context: "piano-roll",
    keys: ["v"],
    modifiers: ["mod"],
    keywords: "midi notes clipboard piano melody",
  },
  {
    id: "music.piano.duplicate",
    action: "Duplicate Piano Roll Notes",
    description: "Duplicate selected MIDI notes at the next available position",
    scope: "music",
    category: "Piano Roll",
    context: "piano-roll",
    keys: ["d"],
    modifiers: ["mod"],
    keywords: "midi notes repeat clone piano melody",
  },
  {
    id: "music.playback",
    action: "Toggle Playback",
    description: "Start or stop Music Studio playback",
    scope: "music",
    category: "Transport",
    keys: ["space"],
  },
];

function normalizeKey(key: string): string {
  const value = key.toLowerCase();
  if (value === " " || value === "spacebar") return "space";
  if (value === "esc") return "escape";
  return value;
}

export function getShortcutsForWorkspace(
  workspace: ShortcutWorkspace,
): ShortcutDefinition[] {
  return SHORTCUT_REGISTRY.filter(
    (item) => item.scope === "global" || item.scope === workspace,
  );
}

export function matchesShortcut(
  shortcut: ShortcutDefinition,
  event: ShortcutEventLike,
): boolean {
  const modifiers = shortcut.modifiers ?? [];
  const wantsMod = modifiers.includes("mod");
  const wantsShift = modifiers.includes("shift");
  const wantsAlt = modifiers.includes("alt");

  if ((event.ctrlKey || event.metaKey) !== wantsMod) return false;
  if (event.shiftKey !== wantsShift) return false;
  if (event.altKey !== wantsAlt) return false;

  const key = normalizeKey(event.key);
  return shortcut.keys.some((candidate) => normalizeKey(candidate) === key);
}

function keyLabel(key: string): string {
  const labels: Record<string, string> = {
    space: "Space",
    delete: "Delete",
    backspace: "Backspace",
    arrowup: "↑",
    arrowdown: "↓",
    arrowleft: "←",
    arrowright: "→",
    escape: "Esc",
  };
  return labels[normalizeKey(key)] ?? key.toUpperCase();
}

export function formatShortcut(
  shortcut: ShortcutDefinition,
  platform: "mac" | "other" = "other",
): string {
  const modifiers = shortcut.modifiers ?? [];
  const mod = modifiers.includes("mod")
    ? platform === "mac" ? "⌘" : "Ctrl"
    : "";
  const shift = modifiers.includes("shift")
    ? platform === "mac" ? "⇧" : "Shift"
    : "";
  const alt = modifiers.includes("alt")
    ? platform === "mac" ? "⌥" : "Alt"
    : "";

  const prefix = platform === "mac"
    ? `${mod}${shift}${alt}`
    : [mod, shift, alt].filter(Boolean).join("+");

  return shortcut.keys
    .map((key) => {
      const label = keyLabel(key);
      if (!prefix) return label;
      return platform === "mac" ? `${prefix}${label}` : `${prefix}+${label}`;
    })
    .join(" / ");
}

export type ShortcutConflict = {
  scope: ShortcutScope;
  chord: string;
  shortcuts: ShortcutDefinition[];
};

export function findShortcutConflicts(
  definitions: readonly ShortcutDefinition[] = SHORTCUT_REGISTRY,
): ShortcutConflict[] {
  const groups = new Map<string, ShortcutConflict>();

  for (const shortcut of definitions) {
    const modifiers = shortcut.modifiers ?? [];
    const prefix = ["mod", "shift", "alt"]
      .filter((modifier) => modifiers.includes(modifier as ShortcutModifier))
      .join("+");

    for (const key of shortcut.keys) {
      const normalized = normalizeKey(key);
      const chord = prefix ? `${prefix}+${normalized}` : normalized;
      const groupKey = `${shortcut.scope}|${shortcut.context ?? "default"}|${chord}`;
      const existing = groups.get(groupKey);

      if (existing) {
        if (!existing.shortcuts.some((item) => item.id === shortcut.id)) {
          existing.shortcuts.push(shortcut);
        }
      } else {
        groups.set(groupKey, {
          scope: shortcut.scope,
          chord,
          shortcuts: [shortcut],
        });
      }
    }
  }

  return Array.from(groups.values()).filter((group) => group.shortcuts.length > 1);
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== "object") return false;

  const element = target as HTMLElement;
  const tagName = element.tagName?.toUpperCase();

  if (["INPUT", "TEXTAREA", "SELECT"].includes(tagName ?? "")) return true;
  if (element.isContentEditable) return true;

  const role = element.getAttribute?.("role");
  if (role === "textbox" || role === "searchbox") return true;

  const contentEditable = element.getAttribute?.("contenteditable");
  if (contentEditable && contentEditable.toLowerCase() !== "false") return true;

  return Boolean(element.closest?.(
    "input, textarea, select, [role='textbox'], [role='searchbox'], " +
    "[contenteditable]:not([contenteditable='false'])",
  ));
}

export const STUDIO_COMMAND_EVENT = "katz-studio:execute-command";

export type StudioCommandRequest = {
  id: string;
};

export function dispatchStudioCommand(id: string): void {
  if (typeof window === "undefined") return;

  window.dispatchEvent(
    new CustomEvent<StudioCommandRequest>(STUDIO_COMMAND_EVENT, {
      detail: { id },
    }),
  );
}
