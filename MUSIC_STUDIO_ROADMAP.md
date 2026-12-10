# KatZ Studio — Music Studio Roadmap

> **Master product roadmap:** [ROADMAP.md](./ROADMAP.md)


Updated: 10 December 2026

## Current foundation — implemented
- [x] 16-step drum sequencer
- [x] Eight-bar arrangement with independent clips
- [x] Built-in drum synthesizers
- [x] Piano Roll with note entry, length and velocity editing
- [x] Mixer with volume, pan, mute and solo
- [x] Instrument waveform, filter and resonance controls
- [x] Delay and reverb
- [x] Custom drum WAV samples, trimming and volume
- [x] WAV and FLAC export
- [x] Live WAV recording
- [x] MIDI import and export
- [x] Project save/load and undo/redo
- [x] Theme integration and playback-following playhead

## Phase 1 — Piano Roll workflow
- [x] Right-click note deletion
- [x] Drag notes to change pitch and position
- [x] Resize notes by dragging their edges
- [x] Snap-to-grid options
- [x] Quantize selected notes
- [x] Multi-note selection
- [ ] Copy, paste and duplicate notes
- [x] Dedicated velocity lane
- [ ] Keyboard shortcuts

## Phase 2 — Arrangement
- [x] Drag and swap clips between bars
- [x] Resize and trim clips
- [x] Select and duplicate multiple clips
- [x] Loop start and end markers
- [ ] Add and remove bars
- [x] Eight-bar automation lanes

## Phase 3 — Instruments
- [x] ADSR envelope controls
- [ ] Additional synthesizer voices
- [x] Layered oscillators
- [x] Instrument presets
- [x] Built-in and custom preset browser
- [x] Drum sample browser and slicing

## Phase 4 — Mixer and effects
- [x] Real-time channel and master level meters (peak/RMS dBFS, peak hold and clipping indicator)
- [x] Three-band master equalizer
- [x] Master compressor
- [x] Per-channel delay and reverb sends
- [x] Send and return buses
- [x] Master EQ and compressor chain
- [x] Automation recording


### Completed milestone — Real-time metering and level monitoring

- [x] Live peak and RMS dBFS readings for Kick, Snare, Hi-hat, Melody and Master.
- [x] Peak-hold marker with one-second hold.
- [x] Latched clipping indicators with individual reset controls.
- [x] Channel analyser taps preserve panning, delay and reverb sends.
- [x] Master analyser observes the final compressor and VST3 output path.
- [x] Meter sampling stops cleanly when its component unmounts or its analyser changes.
- [x] Automated signal calculation, sampler lifecycle and mixer graph integration tests.
- [x] Production build and lint validation.


### Completed milestone — Automation WRITE recording

- [x] Arm and disarm WRITE recording from the Automation panel.
- [x] Record master volume, four channel volumes, four channel pan controls and synth filter cutoff.
- [x] Write points against the live 128-step arrangement playhead.
- [x] Replace points at the same step and keep lane points sorted.
- [x] Record only when WRITE is armed, playback is active and the changed control matches the selected target.
- [x] Commit each control change and its automation point in the same project-history update.
- [x] Add automated recording and Music Studio integration tests.


## Phase 5 — VST3 hosting
- [x] VST3 SDK 3.8.1 compiled
- [x] Native plugin inspection
- [x] Plugin instantiation
- [x] Parameter reading and control
- [x] Initial Electron plugin management interface
- [ ] Real-time plugin audio processing
- [ ] Route plugin audio into the mixer
- [ ] Plugin editor windows
- [ ] Plugin scanning and management
- [ ] Save and restore plugin state
- [ ] Parameter automation
- [x] Package native host with desktop builds

### VST3 real-time transport hardening

- [x] Match processed audio blocks to sequence IDs and play them in order.
- [x] Bound completed and dry-fallback block queues.
- [x] Use the original mixer signal when processing misses its output deadline.
- [x] Drop late blocks instead of inserting them mid-playback.
- [x] Surface native processing failures in Music Studio.
- [x] Test delayed, reordered, duplicate, malformed and overflowing responses.
- [x] Preserve sample-accurate MIDI event offsets in the worklet.

## Phase 6 — Professional workflow
- [x] Autosave and crash recovery
- [x] Project templates
- [x] Native encrypted desktop project vault using ML-KEM-1024, HKDF-SHA-512 and AES-256-GCM
- [x] Scrypt-based passphrase protection for the wrapped private key
- [x] Encrypted project autosaves and independent recovery snapshots
- [x] Encrypted project export and portable encrypted vault backup/restore
- [x] Vault locks on desktop application restart and requires passphrase unlock
- [ ] Export individual stems
- [ ] Export sample rate and bit-depth options
- [ ] CPU and audio latency monitoring
- [ ] Audio engine performance improvements

### Completed milestone — Music Studio 0.5.0 encrypted desktop vault

- [x] Native desktop vault integrated into the Music Studio workflow.
- [x] ML-KEM-1024 key encapsulation with HKDF-SHA-512 key derivation and AES-256-GCM authenticated encryption.
- [x] Scrypt-based passphrase protection for the wrapped private key.
- [x] Encrypted project autosaves and independent encrypted recovery snapshots.
- [x] Encrypted project export and portable encrypted vault backup/restore.
- [x] Vault locks on application restart and requires the passphrase to unlock.
- [x] Electron desktop mode fails closed when the native vault bridge is unavailable instead of silently falling back to plaintext autosaves.
- [x] Browser mode remains available with local unencrypted project storage and an availability warning.

The cryptographic implementation has not received an independent external security audit. Users should maintain separate backups of important projects.

### Next milestone — Piano Roll clipboard and keyboard workflow

Scope and acceptance criteria:

- [ ] Copy selected MIDI notes to a dedicated note clipboard.
- [ ] Paste notes while preserving relative timing, pitch offsets, duration and velocity.
- [ ] Duplicate one note or a multi-note selection without modifying the source notes.
- [ ] Assign fresh note IDs to every pasted or duplicated note.
- [ ] Integrate context-sensitive Piano Roll shortcuts with the shared shortcut registry.
- [ ] Keep shortcuts from firing while the user is entering text in an input or editing a text field.
- [ ] Make each paste or duplicate operation one coherent undoable action.
- [ ] Support undo and redo without losing note timing, pitch, duration or velocity.
- [ ] Add automated tests for single-note and multi-note operations, clipboard isolation, fresh IDs, placement, undo and redo.

### Updated next priorities

1. Piano Roll note copy, paste and duplicate, with reliable multi-note behavior.
2. Contextual Piano Roll keyboard shortcuts integrated with the shared shortcut registry.
3. ~~Real-time channel level meters driven by actual audio signal levels.~~ Completed: per-channel/master peak and RMS meters with automated graph and sampler tests.
4. Automation recording and editing workflow.
5. Individual stem export and sample-rate/bit-depth settings.
6. Arrangement controls for adding and removing bars.
7. CPU and audio-latency monitoring plus audio-engine performance improvements.
8. Real-time VST3 audio processing, mixer routing, plugin state restoration and parameter automation.
9. Additional synthesizer voices, plugin editor windows and expanded plugin management.
