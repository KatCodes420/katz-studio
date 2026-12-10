import {
  MUSIC_BARS, MAX_MUSIC_BARS, MUSIC_PITCH_MAX, MUSIC_PITCH_MIN, MUSIC_STEPS,
  clampMusicBpm, createEmptyMusicPattern, createMusicBars,
  type MusicProject, type MusicNote, type MusicBar,
} from "./model";

const PPQ = 480;
const STEP_TICKS = PPQ / 4;
const BAR_TICKS = PPQ * 4;

type Event = { tick: number; order: number; bytes: number[] };

function writeVarLength(value: number, output: number[]) {
  let buffer = value & 0x7f;
  while ((value >>= 7) > 0) {
    buffer <<= 8;
    buffer |= (value & 0x7f) | 0x80;
  }
  while (true) {
    output.push(buffer & 255);
    if (buffer & 128) buffer >>= 8;
    else break;
  }
}

function encodeTrack(events: Event[]): Uint8Array {
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);
  const output: number[] = [];
  let previous = 0;

  for (const event of events) {
    writeVarLength(event.tick - previous, output);
    output.push(...event.bytes);
    previous = event.tick;
  }

  writeVarLength(0, output);
  output.push(0xff, 0x2f, 0);
  return new Uint8Array(output);
}

function chunk(name: string, data: Uint8Array): Uint8Array {
  const result = new Uint8Array(8 + data.length);
  for (let i = 0; i < 4; i++) result[i] = name.charCodeAt(i);
  new DataView(result.buffer).setUint32(4, data.length);
  result.set(data, 8);
  return result;
}

export function exportMusicMidi(project: MusicProject): Uint8Array {
  const barCount = Array.isArray(project.bars) &&
    project.bars.length >= 1 &&
    project.bars.length <= MAX_MUSIC_BARS
    ? project.bars.length
    : MUSIC_BARS;
  const micros = Math.round(60_000_000 / project.bpm);
  const tempo: Event[] = [
    { tick: 0, order: 0, bytes: [0xff, 0x51, 3, (micros >> 16) & 255, (micros >> 8) & 255, micros & 255] },
    { tick: 0, order: 1, bytes: [0xff, 0x58, 4, 4, 2, 24, 8] },
    // The conductor-track end marker preserves trailing empty bars on import.
    { tick: barCount * BAR_TICKS, order: 2, bytes: [0xff, 0x06, 0] },
  ];

  const notes: Event[] = [];
  const drums = [
    { track: "kick" as const, pitch: 36 },
    { track: "snare" as const, pitch: 38 },
    { track: "hat" as const, pitch: 42 },
  ];

  for (let bar = 0; bar < barCount; bar++) {
    if (!project.arrangement[bar]) continue;
    const barStart = bar * BAR_TICKS;
    const clip = project.bars?.[bar] ?? { pattern: project.pattern, notes: project.notes };

    for (let step = 0; step < MUSIC_STEPS; step++) {
      const tick = barStart + step * STEP_TICKS;

      for (const drum of drums) {
        if (!clip.pattern[drum.track][step]) continue;
        notes.push(
          { tick, order: 1, bytes: [0x99, drum.pitch, 100] },
          { tick: tick + STEP_TICKS, order: 0, bytes: [0x89, drum.pitch, 0] },
        );
      }

      for (const note of clip.notes) {
        if (note.start !== step) continue;
        const length = Math.max(1, Math.min(note.length, MUSIC_STEPS - step));
        notes.push(
          { tick, order: 1, bytes: [0x90, note.pitch, note.velocity] },
          { tick: tick + length * STEP_TICKS, order: 0, bytes: [0x80, note.pitch, 0] },
        );
      }
    }
  }

  const track0 = chunk("MTrk", encodeTrack(tempo));
  const track1 = chunk("MTrk", encodeTrack(notes));
  const header = new Uint8Array([
    0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6,
    0, 1, 0, 2, 1, 0xe0,
  ]);

  const result = new Uint8Array(header.length + track0.length + track1.length);
  result.set(header);
  result.set(track0, header.length);
  result.set(track1, header.length + track0.length);
  return result;
}

function readVarLength(data: Uint8Array, state: { pos: number }, end: number): number {
  let value = 0;
  for (let i = 0; i < 4; i++) {
    if (state.pos >= end) throw new Error("Truncated MIDI event.");
    const byte = data[state.pos++];
    value = (value << 7) | (byte & 0x7f);
    if (!(byte & 0x80)) return value;
  }
  throw new Error("Invalid MIDI variable-length value.");
}

export function importMusicMidi(buffer: ArrayBuffer): {
  bpm: number;
  pattern: MusicProject["pattern"];
  notes: MusicNote[];
  bars: MusicBar[];
} {
  const data = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const text = (offset: number) =>
    String.fromCharCode(...data.subarray(offset, offset + 4));

  if (data.length < 14 || text(0) !== "MThd") {
    throw new Error("This is not a valid MIDI file.");
  }

  const headerLength = view.getUint32(4);
  const format = view.getUint16(8);
  const trackCount = view.getUint16(10);
  const division = view.getUint16(12);

  if (headerLength < 6 || (format !== 0 && format !== 1) ||
      !trackCount || !division || (division & 0x8000)) {
    throw new Error("Unsupported MIDI format or timing.");
  }

  if (8 + headerLength > data.length) {
    throw new Error("Truncated MIDI header.");
  }

  const stepTicks = division / 4;
  const barTicks = division * 4;
  const totalTicks = barTicks * MAX_MUSIC_BARS;
  const bars = createMusicBars(
    createEmptyMusicPattern(),
    [],
    MAX_MUSIC_BARS,
  );
  const pending = new Map<string, { tick: number; velocity: number }[]>();
  let bpm = 110;
  let gotTempo = false;
  let maxTick = 0;
  let pos = 8 + headerLength;

  const addMelodyNote = (
    pitch: number, startTick: number, endTick: number, velocity: number
  ) => {
    const barIndex = Math.floor(startTick / barTicks);
    if (barIndex < 0 || barIndex >= MAX_MUSIC_BARS) return;

    const barStart = barIndex * barTicks;
    const start = Math.min(
      MUSIC_STEPS - 1,
      Math.max(0, Math.round((startTick - barStart) / stepTicks))
    );
    const end = Math.round(
      (Math.min(endTick, barStart + barTicks) - barStart) / stepTicks
    );
    const length = Math.max(1, Math.min(MUSIC_STEPS - start, end - start));

    bars[barIndex].notes.push({
      pitch,
      start,
      length,
      velocity: Math.max(1, Math.min(127, velocity)),
    });
  };

  for (let track = 0; track < trackCount; track++) {
    if (pos + 8 > data.length || text(pos) !== "MTrk") {
      throw new Error("MIDI track is missing or damaged.");
    }

    const trackEnd = pos + 8 + view.getUint32(pos + 4);
    pos += 8;
    if (trackEnd > data.length) throw new Error("Truncated MIDI track.");

    let tick = 0;
    let runningStatus = 0;

    while (pos < trackEnd) {
      const cursor = { pos };
      tick += readVarLength(data, cursor, trackEnd);
      maxTick = Math.max(maxTick, tick);
      pos = cursor.pos;

      if (pos >= trackEnd) throw new Error("Truncated MIDI event.");
      let status = data[pos];
      let firstData = -1;

      if (status & 0x80) {
        pos++;
      } else {
        if (!runningStatus) throw new Error("Invalid MIDI running status.");
        status = runningStatus;
        firstData = data[pos++];
      }

      if (status === 0xff) {
        runningStatus = 0;
        if (pos >= trackEnd) throw new Error("Invalid MIDI metadata.");

        const type = data[pos++];
        const cursor = { pos };
        const length = readVarLength(data, cursor, trackEnd);
        pos = cursor.pos;

        if (pos + length > trackEnd) throw new Error("Truncated MIDI metadata.");

        if (type === 0x51 && length === 3 && !gotTempo) {
          const micros = (data[pos] << 16) | (data[pos + 1] << 8) | data[pos + 2];
          if (micros > 0) {
            bpm = clampMusicBpm(60_000_000 / micros);
            gotTempo = true;
          }
        }

        pos += length;
        continue;
      }

      if (status === 0xf0 || status === 0xf7) {
        runningStatus = 0;
        const cursor = { pos };
        const length = readVarLength(data, cursor, trackEnd);
        pos = cursor.pos + length;
        if (pos > trackEnd) throw new Error("Truncated MIDI system event.");
        continue;
      }

      if (status >= 0xf0) throw new Error("Unsupported MIDI system event.");
      runningStatus = status;

      const command = status & 0xf0;
      const channel = status & 0x0f;
      const dataLength = command === 0xc0 || command === 0xd0 ? 1 : 2;
      const remaining = dataLength - (firstData >= 0 ? 1 : 0);

      if (pos + remaining > trackEnd) {
        throw new Error("Truncated MIDI channel event.");
      }

      const first = firstData >= 0 ? firstData : data[pos++];
      const second = dataLength === 2 ? data[pos++] : 0;

      const isOn = command === 0x90 && second > 0;
      const isOff = command === 0x80 || (command === 0x90 && second === 0);

      if (!isOn && !isOff) continue;

      if (channel === 9) {
        if (!isOn || tick >= totalTicks) continue;

        const drum = first === 35 || first === 36 ? "kick"
          : first === 38 || first === 40 ? "snare"
          : first === 42 || first === 44 || first === 46 ? "hat"
          : null;

        if (drum) {
          const barIndex = Math.floor(tick / barTicks);
          const localTick = tick - barIndex * barTicks;
          const step = Math.min(MUSIC_STEPS - 1, Math.round(localTick / stepTicks));
          bars[barIndex].pattern[drum][step] = true;
        }
        continue;
      }

      if (first < MUSIC_PITCH_MIN || first > MUSIC_PITCH_MAX) continue;
      const key = `${channel}:${first}`;

      if (isOn && tick < totalTicks) {
        const queue = pending.get(key) ?? [];
        queue.push({ tick, velocity: second });
        pending.set(key, queue);
      } else if (isOff) {
        const queue = pending.get(key);
        const onset = queue?.shift();
        if (onset) addMelodyNote(first, onset.tick, tick, onset.velocity);
      }
    }

    pos = trackEnd;
  }

  for (const [key, queue] of pending) {
    const pitch = Number(key.split(":")[1]);
    for (const onset of queue) {
      addMelodyNote(pitch, onset.tick, onset.tick + stepTicks, onset.velocity);
    }
  }

  const importedBarCount = Math.max(
    1,
    Math.min(MAX_MUSIC_BARS, Math.ceil(maxTick / barTicks)),
  );
  const importedBars = bars.slice(0, importedBarCount);

  for (const bar of importedBars) {
    const unique = new Map<string, MusicNote>();
    for (const note of bar.notes) {
      unique.set(`${note.pitch}:${note.start}`, note);
    }
    bar.notes = [...unique.values()].sort(
      (a, b) => a.start - b.start || a.pitch - b.pitch
    );
  }

  return {
    bpm,
    pattern: importedBars[0].pattern,
    notes: importedBars[0].notes,
    bars: importedBars,
  };
}
