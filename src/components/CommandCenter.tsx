import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import type { EditorTool } from "../editor/types";
import "./CommandCenter.css";
import {
  dispatchStudioCommand,
  formatShortcut,
  getShortcutsForWorkspace,
} from "../shortcuts/registry";

type WorkspaceMode = "drawing" | "animating" | "video" | "music";

type Props = {
  workspace: WorkspaceMode;
  onSwitchWorkspace: (workspace: WorkspaceMode) => void;
  onSetDrawingTool: (tool: EditorTool) => void;
  onUndo: () => void;
  onRedo: () => void;
  onOpenAssets: () => void;
  onClose: () => void;
};

type Command = {
  id: string;
  title: string;
  description: string;
  group: string;
  shortcut?: string;
  keywords: string;
  run: () => void;
};

export default function CommandCenter({
  workspace,
  onSwitchWorkspace,
  onSetDrawingTool,
  onUndo,
  onRedo,
  onOpenAssets,
  onClose,
}: Props) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const shortcutPlatform =
    typeof navigator !== "undefined" &&
    /Mac|iPhone|iPad/.test(navigator.userAgent)
      ? "mac" as const
      : "other" as const;

  const commands = useMemo<Command[]>(() => {
    const items: Command[] = [
      {
        id: "workspace-drawing",
        title: "Open Drawing Studio",
        description: "Switch to the illustration workspace",
        group: "Workspaces",
        keywords: "draw illustration canvas svg",
        run: () => onSwitchWorkspace("drawing"),
      },
      {
        id: "workspace-animation",
        title: "Open 2D Animation Studio",
        description: "Switch to the animation workspace",
        group: "Workspaces",
        keywords: "animate frames timeline",
        run: () => onSwitchWorkspace("animating"),
      },
      {
        id: "workspace-video",
        title: "Open Video Studio",
        description: "Switch to the video editing workspace",
        group: "Workspaces",
        keywords: "edit footage clips timeline movie",
        run: () => onSwitchWorkspace("video"),
      },
      {
        id: "workspace-music",
        title: "Open Music Studio",
        description: "Switch to the music production workspace",
        group: "Workspaces",
        keywords: "audio daw compose midi",
        run: () => onSwitchWorkspace("music"),
      },
      {
        id: "open-assets",
        title: "Open Asset Browser",
        description: "Browse shared images, audio and video files",
        group: "Assets",
        keywords: "library media samples pictures sound footage upload",
        run: onOpenAssets,
      },
    ];

    const visibleShortcuts = getShortcutsForWorkspace(workspace).filter(
      (shortcut) => shortcut.scope !== "global" && shortcut.palette !== false,
    );

    for (const shortcut of visibleShortcuts) {
      // Redo has two registered alternatives; display them on one command.
      if (shortcut.id.endsWith(".redo-y")) continue;

      const alternateRedo = shortcut.id.endsWith(".redo")
        ? visibleShortcuts.find(
            (item) => item.id === shortcut.id.replace(/\.redo$/, ".redo-y"),
          )
        : undefined;

      let run = () => dispatchStudioCommand(shortcut.id);

      if (shortcut.id.startsWith("drawing.tool.")) {
        const tool = shortcut.id.slice("drawing.tool.".length) as EditorTool;
        run = () => onSetDrawingTool(tool);
      } else if (shortcut.id === "drawing.undo") {
        run = onUndo;
      } else if (shortcut.id === "drawing.redo") {
        run = onRedo;
      }

      const shortcutLabel = [
        formatShortcut(shortcut, shortcutPlatform),
        ...(alternateRedo ? [formatShortcut(alternateRedo, shortcutPlatform)] : []),
      ].join(" / ");

      items.push({
        id: shortcut.id,
        title: shortcut.action,
        description: shortcut.description,
        group: shortcut.category,
        shortcut: shortcutLabel,
        keywords: `${shortcut.keywords ?? ""} ${shortcut.id}`,
        run,
      });
    }

    return items;
  }, [workspace, onSwitchWorkspace, onSetDrawingTool, onUndo, onRedo, onOpenAssets, shortcutPlatform]);

  const filtered = useMemo(() => {
    const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (terms.length === 0) return commands;

    return commands.filter((command) => {
      const searchable = [
        command.title,
        command.description,
        command.group,
        command.shortcut ?? "",
        command.keywords,
      ].join(" ").toLowerCase();

      return terms.every((term) => searchable.includes(term));
    });
  }, [commands, query]);

  const groups = useMemo(() => {
    const result = new Map<string, Command[]>();
    for (const command of filtered) {
      const group = result.get(command.group) ?? [];
      group.push(command);
      result.set(command.group, group);
    }
    return Array.from(result.entries());
  }, [filtered]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  function handleKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(index + 1, Math.max(filtered.length - 1, 0)));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const command = filtered[activeIndex];
      if (command) {
        onClose();
        command.run();
      }
    }
  }

  let rowIndex = 0;

  return (
    <div
      className="command-center-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="command-center-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="KatZ Studio Command Center"
      >
        <div className="command-center-search">
          <span className="command-center-search-icon" aria-hidden="true">⌕</span>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(event) => {
              setActiveIndex(0);
              setQuery(event.currentTarget.value);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search commands and workspaces..."
            aria-label="Search commands"
            autoComplete="off"
            spellCheck={false}
          />
          <kbd>ESC</kbd>
        </div>

        <div className="command-center-results" role="listbox" aria-label="Commands">
          {groups.map(([group, items]) => (
            <section className="command-center-group" key={group}>
              <h3>{group}</h3>
              {items.map((command) => {
                const index = rowIndex++;
                return (
                  <button
                    className={`command-center-item${activeIndex === index ? " is-active" : ""}`}
                    type="button"
                    role="option"
                    aria-selected={activeIndex === index}
                    key={command.id}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => {
                      onClose();
                      command.run();
                    }}
                  >
                    <span className="command-center-item-copy">
                      <strong>{command.title}</strong>
                      <small>{command.description}</small>
                    </span>
                    {command.shortcut && <kbd>{command.shortcut}</kbd>}
                  </button>
                );
              })}
            </section>
          ))}

          {filtered.length === 0 && (
            <div className="command-center-empty">
              No commands match “{query}”
            </div>
          )}
        </div>

        <footer className="command-center-footer">
          <span><kbd>↑</kbd> <kbd>↓</kbd> Navigate</span>
          <span><kbd>↵</kbd> Run command</span>
          <span><kbd>Esc</kbd> Close</span>
        </footer>
      </section>
    </div>
  );
}
