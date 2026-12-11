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
- [x] Copy, paste and duplicate notes
- [x] Dedicated velocity lane
- [x] Keyboard shortcuts

## Phase 2 — Arrangement
- [x] Drag and swap clips between bars
- [x] Resize and trim clips
- [x] Select and duplicate multiple clips
- [x] Loop start and end markers
- [x] Add and remove bars
- [x] Automation lanes across the arrangement

## Phase 3 — Instruments
- [x] ADSR envelope controls
- [x] Additional synthesizer voices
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
- [x] Real-time plugin audio processing through AudioWorklet and the native host.
- [x] Route plugin audio into the mixer.
- [x] Native plugin editor windows.
- [x] Plugin scanning and management: scan standard platform locations or a selected folder, inspect bundles in isolated processes, deduplicate results and report per-plugin errors.
- [x] Save and restore plugin state in Music Studio projects.
- [x] Live VST3 parameter automation: persist per-plugin/per-parameter lanes, record selected controls with WRITE, and apply normalized sample-offset automation during playback and live mix recording.
- [x] Offline VST3 rendering for full-mix WAV/FLAC and instrument-stem exports, including plugin state restoration, MIDI, sample-offset automation and native processing before tail trimming.
- [x] Package the native VST3 audio server and inspection utility with desktop builds.

### VST3 real-time transport hardening

- [x] Match processed audio blocks to sequence IDs and play them in order.
- [x] Bound completed and dry-fallback block queues.
- [x] Use the original mixer signal when processing misses its output deadline.
- [x] Drop late blocks instead of inserting them mid-playback.
- [x] Surface native processing failures in Music Studio.
- [x] Test delayed, reordered, duplicate, malformed and overflowing responses.
- [x] Preserve sample-accurate MIDI event offsets in the worklet.

### Completed milestone — Offline VST3 rendering

- [x] Start a native offline plugin session separate from the live host and restore the current saved plugin state.
- [x] Render native plugin audio for full-mix WAV/FLAC and instrument-stem exports.
- [x] Send instrument MIDI note events and sample-offset parameter automation to the native host.
- [x] Process audio using the plugin's negotiated native block size.
- [x] Process plugin audio before measuring silence and trimming the final render tail.
- [x] Close offline sessions after rendering and during application shutdown.
- [x] Add automated coverage for offline session isolation, state restoration, block size, MIDI, automation, IPC trust and cleanup.

The integration checks validate the renderer's wiring and lifecycle. They do not replace smoke testing with real third-party plugins on supported desktop platforms.

## Phase 6 — Professional workflow
- [x] Autosave and crash recovery
- [x] Project templates
- [x] Native encrypted desktop project vault using ML-KEM-1024, HKDF-SHA-512 and AES-256-GCM
- [x] Scrypt-based passphrase protection for the wrapped private key
- [x] Encrypted project autosaves and independent recovery snapshots
- [x] Encrypted project export and portable encrypted vault backup/restore
- [x] Vault locks on desktop application restart and requires passphrase unlock
- [x] Export individual stems (single-track WAV and all-stems ZIP)
- [x] Export sample-rate selection (44.1/48/96 kHz) and WAV bit-depth options (16/24/32-bit)
- [x] Main-thread audio scheduler-load and browser AudioContext latency monitoring (sample rate and base/output latency where supported; does not report audio-render-thread CPU).
- [x] Targeted live-scheduler allocation reduction using direct drum-lane checks and melody-note iteration; live and offline scheduling remain separate paths.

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

### Completed milestone — Piano Roll clipboard and keyboard workflow

- [x] Copy selected MIDI notes to a dedicated note clipboard.
- [x] Paste notes while preserving relative timing, pitch offsets, duration and velocity.
- [x] Duplicate one note or a multi-note selection without modifying the source notes.
- [x] Assign fresh note IDs to every pasted or duplicated note.
- [x] Integrate context-sensitive Piano Roll shortcuts with the shared shortcut registry.
- [x] Keep shortcuts from firing while the user is entering text in an input or editing a text field.
- [x] Make each paste or duplicate operation one coherent undoable action.
- [x] Support undo and redo without losing note timing, pitch, duration or velocity.
- [x] Add automated tests for single-note and multi-note operations, clipboard isolation, fresh IDs, placement, undo and redo.

### Completed milestone — Stem export and render format settings

- [x] Export an individual mixer channel as a stereo WAV stem.
- [x] Export Kick, Snare, Hat and Melody stems together as a ZIP archive.
- [x] Route single-stem and all-stems export through the same offline-render isolation path.
- [x] Export the selected stem even when that channel is muted in the live mix; ignore unrelated solo selections while isolating a stem.
- [x] Preserve per-channel pan, volume, delay/reverb sends and the shared master processing chain.
- [x] Select 44.1, 48 or 96 kHz output sample rate for WAV and FLAC rendering.
- [x] Select 16-, 24- or 32-bit integer PCM for WAV output; FLAC remains encoded by the existing 16-bit encoder.
- [x] Add byte-level WAV and ZIP integrity tests and stem-render integration checks.

### Completed milestone — Audio clip arrangement and offline export

- [x] Store imported WAV assets separately from project JSON in integrity-checked chunks.
- [x] Support encrypted audio-asset storage through the Electron Music Studio vault.
- [x] Represent clips non-destructively with arrangement position, source start/end, gain and fade metadata.
- [x] Import, add, move, trim, split, adjust, select and remove audio clips in the arrangement workflow.
- [x] Decode and schedule audio clips during live arrangement playback.
- [x] Include audio clips in full-song WAV/FLAC mix exports.
- [x] Include clips in selected-bar renders, including clips crossing the bar boundary with their source offset and fade progress preserved.
- [x] Export a dedicated Audio Clips WAV stem and include it in the all-stems ZIP.
- [x] Add automated coverage for asset storage, project validation, playback envelopes, buffer clearing, render timing, fades and export routing.

### Completed milestone — Audio clip mixer integration

- [x] Add a backward-compatible `audioClips` mixer channel to new and existing projects.
- [x] Route live audio clips through dedicated channel gain, pan, mute/solo, delay/reverb sends and analyser.
- [x] Expose Audio Clips mixer controls and live peak/RMS/clipping metering.
- [x] Support volume and pan automation for the Audio Clips channel.
- [x] Route full-mix, selected-bar and Audio Clips stem renders through the dedicated channel while preserving non-destructive clip trims and fades.
- [x] Keep Kick, Snare, Hat and Melody stems isolated from the Audio Clips stem and include the Audio Clips stem once in the all-stems ZIP.
- [x] Add regression coverage for mixer defaults, legacy project parsing, stem isolation, automation, metering and offline routing.

The Music test suite, production build and lint pass. Real Electron desktop smoke testing with imported audio assets and vault lock/unlock remains outstanding.

### Updated next priorities

1. **End-to-end desktop export validation.** Smoke-test full-mix, selected-bar, instrument-stem and Audio Clips stem exports with imported audio assets, including vault lock/unlock and third-party VST3 plugins.
2. **Additional instruments.** Expand the built-in instrument and preset library.
