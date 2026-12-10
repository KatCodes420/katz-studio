import { memo, useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent } from "react";
import { Copy, Minus, Plus, Trash2 } from "lucide-react";
import {
  MUSIC_PITCH_MAX,
  MUSIC_PITCH_MIN,
  MUSIC_STEPS,
  type MusicNote,
} from "../music/model";
import "./MusicPianoRoll.css";
import {
  isEditableTarget,
  matchesShortcut,
  SHORTCUT_REGISTRY,
  STUDIO_COMMAND_EVENT,
  type StudioCommandRequest,
} from "../shortcuts/registry";

type NotePatch = Partial<Pick<MusicNote, "length" | "velocity">>;
type Props = {
  notes: MusicNote[];
  onToggleNote: (pitch: number, start: number) => void;
  onUpdateNote: (pitch: number, start: number, patch: NotePatch) => void;
  onMoveNote: (pitch: number, start: number, nextPitch: number, nextStart: number) => boolean;
  onQuantizeNote: (pitch: number, start: number, gridSteps: number) => number | null;
  onDeleteNotes: (targets: Array<Pick<MusicNote, "pitch" | "start">>) => void;
  onDuplicateNotes: (targets: MusicNote[]) => Array<{ pitch: number; start: number }> | null;
  onPasteNotes: (notes: MusicNote[]) => Array<{ pitch: number; start: number }> | null;
  onTransposeNotes: (targets: MusicNote[], semitones: number) => Array<{ pitch: number; start: number }> | null;
};

type NoteDrag = {
  sourceKey: string;
  mode: "move" | "resize";
  original: MusicNote;
  pointerX: number;
  stepWidth: number;
  pitch: number;
  start: number;
  length: number;
};

type VelocityDrag = {
  note: MusicNote;
  key: string;
  top: number;
  height: number;
  velocity: number;
};

const PITCH_NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const BLACK_PITCHES = new Set([1, 3, 6, 8, 10]);
const PITCHES = Array.from(
  { length: MUSIC_PITCH_MAX - MUSIC_PITCH_MIN + 1 },
  (_, index) => MUSIC_PITCH_MAX - index,
);
const noteName = (pitch: number) => `${PITCH_NAMES[pitch % 12]}${Math.floor(pitch / 12) - 1}`;
const noteKey = (pitch: number, start: number) => `${pitch}:${start}`;

const MusicPianoRoll = memo(function MusicPianoRoll({
  notes,
  onToggleNote,
  onUpdateNote,
  onMoveNote,
  onQuantizeNote,
  onDeleteNotes,
  onDuplicateNotes,
  onPasteNotes,
  onTransposeNotes,
}: Props) {
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [noteClipboard, setNoteClipboard] = useState<MusicNote[]>([]);
  const pianoRootRef = useRef<HTMLElement | null>(null);
  const [snapSteps, setSnapSteps] = useState(1);
  const [dragPreview, setDragPreview] = useState<NoteDrag | null>(null);
  const dragRef = useRef<NoteDrag | null>(null);
  const timelineRef = useRef<HTMLDivElement | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const velocityLaneRef = useRef<HTMLDivElement | null>(null);
  const velocityDragRef = useRef<VelocityDrag | null>(null);
  const velocityCleanupRef = useRef<(() => void) | null>(null);
  const [velocityPreview, setVelocityPreview] = useState<{ key: string; value: number } | null>(null);
  const suppressClickRef = useRef(false);

  useEffect(() => () => {
    dragRef.current = null;
    dragCleanupRef.current?.();
    velocityDragRef.current = null;
    velocityCleanupRef.current?.();
  }, []);
  const selectedNotes = useMemo(() => notes.filter((note) =>
    selectedKeys.includes(noteKey(note.pitch, note.start))
  ), [notes, selectedKeys]);
  const selectedNote = selectedNotes.length === 1 ? selectedNotes[0] : null;

  const selectOrCreate = (pitch: number, step: number) => {
    pianoRootRef.current?.focus();
    const existing = notes.find((note) => note.pitch === pitch && note.start === step);
    if (existing) {
      setSelectedKeys([noteKey(pitch, step)]);
      return;
    }
    onToggleNote(pitch, step);
    setSelectedKeys([noteKey(pitch, step)]);
    pianoRootRef.current?.focus();
  };

  const beginVelocityDrag = (
    event: ReactMouseEvent<HTMLButtonElement>,
    note: MusicNote,
  ) => {
    if (event.button !== 0 || velocityDragRef.current) return;

    const bounds = velocityLaneRef.current?.getBoundingClientRect();
    if (!bounds || bounds.height <= 0) return;

    event.preventDefault();
    event.stopPropagation();
    pianoRootRef.current?.focus();

    const key = noteKey(note.pitch, note.start);
    const drag: VelocityDrag = {
      note,
      key,
      top: bounds.top,
      height: bounds.height,
      velocity: note.velocity,
    };

    velocityDragRef.current = drag;
    setSelectedKeys([key]);
    setVelocityPreview({ key, value: note.velocity });

    const handleMove = (moveEvent: MouseEvent) => {
      const current = velocityDragRef.current;
      if (!current) return;

      const ratio = Math.max(
        0,
        Math.min(1, (current.top + current.height - moveEvent.clientY) / current.height)
      );
      const velocity = Math.max(1, Math.min(127, Math.round(ratio * 127)));
      const next = { ...current, velocity };
      velocityDragRef.current = next;
      setVelocityPreview({ key: next.key, value: velocity });
    };

    let cleanup = () => {};

    const handleUp = () => {
      const current = velocityDragRef.current;
      velocityDragRef.current = null;
      setVelocityPreview(null);
      cleanup();

      if (current && current.velocity !== current.note.velocity) {
        onUpdateNote(current.note.pitch, current.note.start, {
          velocity: current.velocity,
        });
      }
    };

    cleanup = () => {
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleUp);
      velocityCleanupRef.current = null;
    };

    velocityCleanupRef.current = cleanup;
    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", handleUp);
  };

  const beginNoteDrag = (event: ReactMouseEvent<HTMLButtonElement>, note: MusicNote) => {
    if (event.button !== 0 || dragRef.current || event.shiftKey) return;

    const timeline = timelineRef.current;
    if (!timeline) return;

    const stepWidth = timeline.clientWidth / MUSIC_STEPS;
    if (stepWidth <= 0) return;

    event.preventDefault();
    pianoRootRef.current?.focus();

    const resizeHandle = event.target instanceof Element &&
      event.target.closest(".music-piano-resize-handle") !== null;

    const key = noteKey(note.pitch, note.start);
    const drag: NoteDrag = {
      sourceKey: key,
      mode: resizeHandle ? "resize" : "move",
      original: note,
      pointerX: event.clientX,
      stepWidth,
      pitch: note.pitch,
      start: note.start,
      length: note.length,
    };

    dragRef.current = drag;
    setDragPreview(drag);
    setSelectedKeys([key]);

    const handleMove = (moveEvent: MouseEvent) => {
      const current = dragRef.current;
      if (!current) return;

      const delta = Math.round(
        (moveEvent.clientX - current.pointerX) / current.stepWidth
      );

      if (current.mode === "resize") {
        const next = {
          ...current,
          length: Math.max(
            1,
            Math.min(
              MUSIC_STEPS - current.original.start,
              Math.round(
                (current.original.start + current.original.length + delta) / snapSteps
              ) * snapSteps - current.original.start
            )
          ),
        };
        dragRef.current = next;
        setDragPreview(next);
        return;
      }

      const bounds = timeline.getBoundingClientRect();
      const headerHeight = timeline.querySelector<HTMLElement>(
        ".music-piano-step-header"
      )?.getBoundingClientRect().height ?? 31;
      const rowHeight = timeline.querySelector<HTMLElement>(
        ".music-piano-row"
      )?.getBoundingClientRect().height ?? 27;

      const rowIndex = Math.floor(
        (moveEvent.clientY - bounds.top - headerHeight) / rowHeight
      );

      const pitch = rowIndex >= 0 && rowIndex < PITCHES.length
        ? MUSIC_PITCH_MAX - rowIndex
        : current.original.pitch;

      const next = {
        ...current,
        pitch,
        start: Math.max(
          0,
          Math.min(
            Math.floor((MUSIC_STEPS - current.original.length) / snapSteps) * snapSteps,
            Math.round((current.original.start + delta) / snapSteps) * snapSteps
          )
        ),
      };

      dragRef.current = next;
      setDragPreview(next);
    };

    let cleanup = () => {};

    const handleUp = () => {
      const current = dragRef.current;
      if (!current) {
        cleanup();
        return;
      }

      dragRef.current = null;
      setDragPreview(null);
      cleanup();

      if (
        current.mode === "move" &&
        (current.pitch !== current.original.pitch ||
          current.start !== current.original.start)
      ) {
        suppressClickRef.current = true;
        window.setTimeout(() => { suppressClickRef.current = false; }, 0);

        if (onMoveNote(
          current.original.pitch,
          current.original.start,
          current.pitch,
          current.start
        )) {
          setSelectedKeys([noteKey(current.pitch, current.start)]);
        }
      } else if (
        current.mode === "resize" &&
        current.length !== current.original.length
      ) {
        suppressClickRef.current = true;
        window.setTimeout(() => { suppressClickRef.current = false; }, 0);

        onUpdateNote(current.original.pitch, current.original.start, {
          length: current.length,
        });
      }
    };

    cleanup = () => {
      window.removeEventListener("mousemove", handleMove);
      window.removeEventListener("mouseup", handleUp);
      dragCleanupRef.current = null;
    };

    dragCleanupRef.current = cleanup;
    window.addEventListener("mousemove", handleMove);
    window.addEventListener("mouseup", handleUp);
  };

  const deleteSelected = () => {
    if (!selectedNotes.length) return;
    onDeleteNotes(selectedNotes.map(({ pitch, start }) => ({ pitch, start })));
    setSelectedKeys([]);
  };

  const copySelected = useCallback(() => {
    if (!selectedNotes.length) return;
    setNoteClipboard(selectedNotes.map((note) => ({ ...note })));
  }, [selectedNotes]);

  const pasteCopied = useCallback(() => {
    if (!noteClipboard.length) return;
    const copies = onPasteNotes(noteClipboard);
    if (copies?.length) {
      setSelectedKeys(copies.map(({ pitch, start }) => noteKey(pitch, start)));
      pianoRootRef.current?.focus();
    }
  }, [noteClipboard, onPasteNotes]);

  const duplicateSelected = useCallback(() => {
    if (!selectedNotes.length) return;
    const copies = onDuplicateNotes(selectedNotes);
    if (copies?.length) {
      setSelectedKeys(copies.map(({ pitch, start }) => noteKey(pitch, start)));
      pianoRootRef.current?.focus();
    }
  }, [selectedNotes, onDuplicateNotes]);

  const transposeSelected = useCallback((semitones: number) => {
    if (!selectedNotes.length) return;
    const moved = onTransposeNotes(selectedNotes, semitones);
    if (moved?.length) {
      setSelectedKeys(moved.map(({ pitch, start }) => noteKey(pitch, start)));
    }
  }, [selectedNotes, onTransposeNotes]);


  useEffect(() => {
    const handleStudioCommand = (event: Event) => {
      const request = (event as CustomEvent<StudioCommandRequest>).detail;
      if (!request) return;

      switch (request.id) {
        case "music.piano.copy":
          copySelected();
          break;
        case "music.piano.paste":
          pasteCopied();
          break;
        case "music.piano.duplicate":
          duplicateSelected();
          break;
      }
    };

    window.addEventListener(STUDIO_COMMAND_EVENT, handleStudioCommand);
    return () => window.removeEventListener(STUDIO_COMMAND_EVENT, handleStudioCommand);
  }, [copySelected, pasteCopied, duplicateSelected]);

  const handlePianoKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (isEditableTarget(event.target)) return;

    const shortcut = SHORTCUT_REGISTRY.find((item) =>
      item.scope === "music" &&
      item.context === "piano-roll" &&
      matchesShortcut(item, event)
    );

    if (shortcut) {
      event.preventDefault();
      event.stopPropagation();

      switch (shortcut.id) {
        case "music.piano.copy":
          copySelected();
          break;
        case "music.piano.paste":
          pasteCopied();
          break;
        case "music.piano.duplicate":
          duplicateSelected();
          break;
      }
      return;
    }

    const key = event.key.toLowerCase();

    if ((key === "delete" || key === "backspace") && selectedNotes.length) {
      event.preventDefault();
      event.stopPropagation();
      deleteSelected();
      return;
    }

    if ((key === "arrowup" || key === "arrowdown") && selectedNotes.length) {
      event.preventDefault();
      event.stopPropagation();
      const distance = event.shiftKey ? 12 : 1;
      transposeSelected(key === "arrowup" ? distance : -distance);
    }
  };

  return (
    <section
      className="music-piano"
      ref={pianoRootRef}
      tabIndex={-1}
      onKeyDown={handlePianoKeyDown}
    >
      <header className="music-piano-header">
        <div>
          <span className="music-eyebrow">MELODIC EDITOR</span>
          <h2>Piano Roll</h2>
          <p>Click an empty cell to add a note. Select a note to edit its length and velocity.</p>
        </div>
        <div className="music-piano-header-tools">
          <label className="music-piano-snap">
            <span>SNAP</span>
            <select value={snapSteps} onChange={e => setSnapSteps(Number(e.target.value))}>
              <option value={1}>1/16</option>
              <option value={2}>1/8</option>
              <option value={4}>1/4</option>
              <option value={8}>1/2</option>
            </select>
          </label>
          <span className="music-piano-range">C4 – B5</span>
        </div>
      </header>

      <div className="music-piano-scroll">
        <div className="music-piano-keys" aria-hidden="true">
          <div className="music-piano-keys-spacer" />
          {PITCHES.map((pitch) => {
            const pitchClass = pitch % 12;
            const isBlack = BLACK_PITCHES.has(pitchClass);
            return (
              <div
                className={`music-piano-key ${isBlack ? "is-black" : ""} ${pitchClass === 0 ? "is-c" : ""}`}
                key={pitch}
              >
                <span>{noteName(pitch)}</span>
              </div>
            );
          })}
        </div>

        <div className="music-piano-timeline" ref={timelineRef}>
          <div className="music-piano-step-header">
            {Array.from({ length: MUSIC_STEPS }, (_, step) => (
              <span className={step % 4 === 0 ? "is-beat" : ""} key={step}>
                {step % 4 === 0 ? step / 4 + 1 : ""}
              </span>
            ))}
          </div>

          {PITCHES.map((pitch) => {
            const pitchClass = pitch % 12;
            const rowNotes = notes.filter((note) => note.pitch === pitch);
            return (
              <div
                className={`music-piano-row ${BLACK_PITCHES.has(pitchClass) ? "is-black-row" : ""} ${pitchClass === 0 ? "is-c-row" : ""}`}
                key={pitch}
                data-pitch={pitch}
                aria-label={`${noteName(pitch)} note row`}
              >
                {Array.from({ length: MUSIC_STEPS }, (_, step) => {
                  const startsHere = rowNotes.some((note) => note.start === step);
                  const covered = rowNotes.some((note) => step > note.start && step < note.start + note.length);
                  return (
                    <button
                      className={`music-piano-cell ${covered ? "is-covered" : ""}`} data-step={step}
                      type="button"
                      key={step}
                      disabled={covered}
                      aria-label={`${startsHere ? "Select" : "Add"} ${noteName(pitch)} at step ${step + 1}`}
                      onClick={() => selectOrCreate(pitch, step)}
                    />
                  );
                })}
                {rowNotes.map((note) => {
                  const key = noteKey(note.pitch, note.start);
                  const preview = dragPreview?.sourceKey === key ? dragPreview : null;
                  const displayStart = preview?.start ?? note.start;
                  const displayLength = preview?.length ?? note.length;
                  const displayPitch = preview?.pitch ?? note.pitch;
                  return (
                    <button
                      className={`music-piano-note ${selectedKeys.includes(key) ? "is-selected" : ""} ${preview ? "is-dragging" : ""}`}
                      style={{
                        gridColumn: `${displayStart + 1} / span ${displayLength}`,
                        transform: preview ? `translateY(${(note.pitch - displayPitch) * 27}px)` : undefined,
                        zIndex: preview ? 5 : undefined,
                      }}
                      type="button"
                      key={key}
                      onMouseDown={(event) => beginNoteDrag(event, note)}
                      draggable={false}
                      onClick={(event) => {
                        pianoRootRef.current?.focus();
                        if (suppressClickRef.current) {
                          suppressClickRef.current = false;
                          return;
                        }
                        if (event.shiftKey) {
                          setSelectedKeys((current) =>
                            current.includes(key)
                              ? current.filter((item) => item !== key)
                              : [...current, key]
                          );
                        } else {
                          setSelectedKeys([key]);
                        }
                      }}
                      onContextMenu={(event) => {
                        event.preventDefault();
                        onToggleNote(note.pitch, note.start);
                        setSelectedKeys((current) => current.filter((item) => item !== key));
                      }}
                      aria-label={`Drag to move ${noteName(pitch)}; drag right edge to resize; right-click to delete`}
                      title={`${noteName(pitch)} · ${note.length} steps · Drag to move · Drag right edge to resize · Right-click to delete`}
                    >
                      {note.length > 1 ? noteName(pitch) : ""}
                      <span className="music-piano-resize-handle" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      <div className="music-piano-velocity-scroll">
        <div className="music-piano-velocity-label">VELOCITY</div>
        <div className="music-piano-velocity-grid" ref={velocityLaneRef}>
          {Array.from({ length: MUSIC_STEPS }, (_, step) => {
            const stepNotes = notes.filter((note) => note.start === step);
            return (
              <div className="music-piano-velocity-step" key={step}>
                {stepNotes.map((note, index) => {
                  const key = noteKey(note.pitch, note.start);
                  const value = velocityPreview?.key === key
                    ? velocityPreview.value
                    : note.velocity;
                  return (
                    <button
                      key={key}
                      type="button"
                      className={`music-piano-velocity-bar ${selectedKeys.includes(key) ? "is-selected" : ""}`}
                      style={{
                        left: `${index * 100 / stepNotes.length}%`,
                        width: `${100 / stepNotes.length}%`,
                        height: `${value / 127 * 100}%`,
                      }}
                      onMouseDown={(event) => beginVelocityDrag(event, note)}
                      title={`${noteName(note.pitch)} · Velocity ${value} · Drag to adjust`}
                      aria-label={`${noteName(note.pitch)} velocity ${value}. Drag vertically to adjust.`}
                    />
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      <div className="music-piano-editor">
        <div className="music-piano-clipboard-tools">
          <button type="button" disabled={!selectedNotes.length} onClick={copySelected}>
            Copy notes
          </button>
          <button type="button" disabled={!noteClipboard.length} onClick={pasteCopied}>
            Paste notes
          </button>
          <span>Ctrl/Cmd+C · V · D · Delete · ↑/↓ transpose · Shift+↑/↓ octave</span>
        </div>
        {selectedNotes.length > 1 ? (
          <>
            <div className="music-piano-selected">
              <span className="music-piano-selected-dot" />
              <strong>{selectedNotes.length} NOTES</strong>
              <small>SELECTED</small>
            </div>
            <button
              type="button"
              className="music-piano-duplicate"
              onClick={duplicateSelected}
            ><Copy size={13} /> Duplicate notes</button>
            <button type="button" className="music-piano-delete" onClick={deleteSelected}>
              <Trash2 size={13} /> Delete notes
            </button>
          </>
        ) : selectedNote ? (
          <>
            <div className="music-piano-selected">
              <span className="music-piano-selected-dot" />
              <strong>{noteName(selectedNote.pitch)}</strong>
              <small>STEP {selectedNote.start + 1}</small>
            </div>

            <label className="music-piano-length">
              <span>NOTE LENGTH</span>
              <div>
                <button
                  type="button"
                  aria-label="Shorten note"
                  disabled={selectedNote.length <= 1}
                  onClick={() => onUpdateNote(selectedNote.pitch, selectedNote.start, { length: selectedNote.length - 1 })}
                ><Minus size={13} /></button>
                <input
                  aria-label="Note length in steps"
                  type="number"
                  min="1"
                  max={MUSIC_STEPS - selectedNote.start}
                  value={selectedNote.length}
                  onChange={(event) => {
                    if (event.target.value !== "") {
                      const value = Number(event.target.value);
                      if (Number.isFinite(value)) onUpdateNote(selectedNote.pitch, selectedNote.start, { length: value });
                    }
                  }}
                />
                <button
                  type="button"
                  aria-label="Lengthen note"
                  disabled={selectedNote.length >= MUSIC_STEPS - selectedNote.start}
                  onClick={() => onUpdateNote(selectedNote.pitch, selectedNote.start, { length: selectedNote.length + 1 })}
                ><Plus size={13} /></button>
              </div>
            </label>

            <label className="music-piano-velocity">
              <span>VELOCITY <strong>{selectedNote.velocity}</strong></span>
              <input
                aria-label="Note velocity"
                type="range"
                min="1"
                max="127"
                value={selectedNote.velocity}
                onChange={(event) => onUpdateNote(selectedNote.pitch, selectedNote.start, { velocity: Number(event.target.value) })}
              />
            </label>

            <button
              type="button"
              className="music-piano-quantize"
              onClick={() => {
                const next = onQuantizeNote(selectedNote.pitch, selectedNote.start, snapSteps);
                if (next !== null) setSelectedKeys([noteKey(selectedNote.pitch, next)]);
              }}
            >Quantize</button>
            <button type="button" className="music-piano-delete" onClick={deleteSelected}>
              <Trash2 size={13} /> Delete note
            </button>
          </>
        ) : (
          <span className="music-piano-hint">Shift-click notes to select multiple · {notes.length} note{notes.length === 1 ? "" : "s"}</span>
        )}
      </div>
    </section>
  );
});

export default MusicPianoRoll;
