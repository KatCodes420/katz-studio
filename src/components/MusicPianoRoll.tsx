import { useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import {
  ClipboardPaste, Copy, CopyPlus, Minus, Plus, Trash2,
} from "lucide-react";
import {
  MUSIC_PITCH_MAX,
  MUSIC_PITCH_MIN,
  MUSIC_STEPS,
  pasteMusicNotes,
  type MusicNote,
} from "../music/model";
import "./MusicPianoRoll.css";

type NotePatch = Partial<Pick<MusicNote, "length" | "velocity">>;
type Props = {
  notes: MusicNote[];
  playhead: number;
  onToggleNote: (pitch: number, start: number) => void;
  onUpdateNote: (pitch: number, start: number, patch: NotePatch) => void;
  onReplaceNotes: (notes: MusicNote[]) => void;
};

const PITCH_NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
const BLACK_PITCHES = new Set([1, 3, 6, 8, 10]);
const PITCHES = Array.from(
  { length: MUSIC_PITCH_MAX - MUSIC_PITCH_MIN + 1 },
  (_, index) => MUSIC_PITCH_MAX - index,
);
const noteName = (pitch: number) => `${PITCH_NAMES[pitch % 12]}${Math.floor(pitch / 12) - 1}`;
const noteKey = (pitch: number, start: number) => `${pitch}:${start}`;

export default function MusicPianoRoll({
  notes,
  playhead,
  onToggleNote,
  onUpdateNote,
  onReplaceNotes,
}: Props) {
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [noteClipboard, setNoteClipboard] = useState<MusicNote[]>([]);

  const selectedNotes = notes.filter((note) =>
    selectedKeys.includes(noteKey(note.pitch, note.start))
  );
  const selectedNote = selectedNotes.length === 1 ? selectedNotes[0] : null;

  const selectOrCreate = (pitch: number, step: number) => {
    const existing = notes.find((note) => note.pitch === pitch && note.start === step);
    if (existing) {
      setSelectedKeys([noteKey(pitch, step)]);
      return;
    }
    onToggleNote(pitch, step);
    setSelectedKeys([noteKey(pitch, step)]);
  };

  const selectNote = (key: string, shift: boolean) => {
    if (!shift) {
      setSelectedKeys([key]);
      return;
    }
    setSelectedKeys((current) =>
      current.includes(key)
        ? current.filter((item) => item !== key)
        : [...current, key]
    );
  };

  const deleteSelected = () => {
    if (!selectedNotes.length) return;
    const selected = new Set(selectedKeys);
    onReplaceNotes(
      notes.filter((note) => !selected.has(noteKey(note.pitch, note.start)))
    );
    setSelectedKeys([]);
  };

  const copySelected = () => {
    if (!selectedNotes.length) return;
    setNoteClipboard(selectedNotes.map((note) => ({ ...note })));
  };

  const pasteNotes = (source: MusicNote[]) => {
    if (!source.length) return;

    const targetStart = selectedNotes.length
      ? Math.max(...selectedNotes.map((note) => note.start + note.length))
      : 0;

    const nextNotes = pasteMusicNotes(notes, source, targetStart);
    if (nextNotes === notes) return;

    const addedNotes = nextNotes.filter((note) => !notes.includes(note));
    if (!addedNotes.length) return;

    onReplaceNotes(nextNotes);
    setSelectedKeys(addedNotes.map((note) => noteKey(note.pitch, note.start)));
  };

  const pasteClipboard = () => pasteNotes(noteClipboard);

  const duplicateSelected = () => {
    if (!selectedNotes.length) return;
    const copies = selectedNotes.map((note) => ({ ...note }));
    setNoteClipboard(copies);
    pasteNotes(copies);
  };

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLElement>) => {
    const target = event.target;
    if (
      target instanceof HTMLElement &&
      (target.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
    ) {
      return;
    }

    const key = event.key.toLowerCase();
    const modifier = (event.ctrlKey || event.metaKey) && !event.altKey;

    if (modifier && key === "a") {
      event.preventDefault();
      event.stopPropagation();
      setSelectedKeys(notes.map((note) => noteKey(note.pitch, note.start)));
      return;
    }

    if (modifier && key === "c") {
      event.preventDefault();
      event.stopPropagation();
      copySelected();
      return;
    }

    if (modifier && key === "v") {
      event.preventDefault();
      event.stopPropagation();
      pasteClipboard();
      return;
    }

    if (modifier && key === "d") {
      event.preventDefault();
      event.stopPropagation();
      duplicateSelected();
      return;
    }

    if (key === "delete" || key === "backspace") {
      if (!selectedNotes.length) return;
      event.preventDefault();
      event.stopPropagation();
      deleteSelected();
      return;
    }

    if (key === "escape" && selectedKeys.length) {
      event.preventDefault();
      event.stopPropagation();
      setSelectedKeys([]);
    }
  };

  return (
    <section
      className="music-piano"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      aria-label="Piano Roll. Shift-click notes to select multiple. Control or Command A selects all notes."
    >
      <header className="music-piano-header">
        <div>
          <span className="music-eyebrow">MELODIC EDITOR</span>
          <h2>Piano Roll</h2>
          <p>Click to add or select notes. Shift-click to select multiple notes.</p>
        </div>
        <div className="music-piano-header-actions">
          <button
            type="button"
            className="music-piano-action"
            aria-label="Copy selected notes"
            title="Copy notes (Ctrl/Cmd+C)"
            disabled={!selectedNotes.length}
            onClick={copySelected}
          ><Copy size={14} /> Copy</button>
          <button
            type="button"
            className="music-piano-action"
            aria-label="Paste notes"
            title="Paste notes (Ctrl/Cmd+V)"
            disabled={!noteClipboard.length}
            onClick={pasteClipboard}
          ><ClipboardPaste size={14} /> Paste</button>
          <button
            type="button"
            className="music-piano-action"
            aria-label="Duplicate selected notes"
            title="Duplicate notes (Ctrl/Cmd+D)"
            disabled={!selectedNotes.length}
            onClick={duplicateSelected}
          ><CopyPlus size={14} /> Duplicate</button>
          <button
            type="button"
            className="music-piano-action music-piano-action-delete"
            aria-label="Delete selected notes"
            title="Delete selected notes (Delete)"
            disabled={!selectedNotes.length}
            onClick={deleteSelected}
          ><Trash2 size={14} /></button>
        </div>
        <span className="music-piano-range">C4 – B5</span>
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

        <div className="music-piano-timeline">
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
                aria-label={`${noteName(pitch)} note row`}
              >
                {Array.from({ length: MUSIC_STEPS }, (_, step) => {
                  const startsHere = rowNotes.some((note) => note.start === step);
                  const covered = rowNotes.some((note) =>
                    step > note.start && step < note.start + note.length
                  );
                  return (
                    <button
                      className={`music-piano-cell ${step === playhead ? "is-playhead" : ""} ${covered ? "is-covered" : ""}`}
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
                  const isSelected = selectedKeys.includes(key);
                  return (
                    <button
                      className={`music-piano-note ${isSelected ? "is-selected" : ""} ${isSelected && selectedNotes.length > 1 ? "is-multi-selected" : ""}`}
                      style={{ gridColumn: `${note.start + 1} / span ${note.length}` }}
                      type="button"
                      key={key}
                      onClick={(event) => selectNote(key, event.shiftKey)}
                      aria-pressed={isSelected}
                      aria-label={`${noteName(pitch)}, step ${note.start + 1}, ${note.length} steps, velocity ${note.velocity}`}
                      title={`${noteName(pitch)} · ${note.length} step${note.length === 1 ? "" : "s"} · velocity ${note.velocity}`}
                    >
                      {note.length > 1 ? noteName(pitch) : ""}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>

      <div className="music-piano-editor">
        {selectedNote ? (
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

            <button type="button" className="music-piano-delete" onClick={deleteSelected}>
              <Trash2 size={13} /> Delete note
            </button>
          </>
        ) : selectedNotes.length > 1 ? (
          <span className="music-piano-hint">
            {selectedNotes.length} notes selected · Copy, duplicate or delete as a group
          </span>
        ) : (
          <span className="music-piano-hint">
            Select a note to edit its properties · {notes.length} note{notes.length === 1 ? "" : "s"}
          </span>
        )}
      </div>
      <footer className="music-piano-shortcuts">
        Shift-click: multi-select · Ctrl/Cmd+A: select all · C: copy · V: paste · D: duplicate · Delete: remove
      </footer>
    </section>
  );
}
