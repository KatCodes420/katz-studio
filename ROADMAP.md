# KatZ Studio — Professional Feature Benchmark & Master Roadmap

Updated: 12 December 2026

## 1. Product vision

KatZ Studio is an integrated creative suite with four serious creative tools:

- Drawing Studio
- Animation Studio
- Video Studio
- Music Studio

The goal is not to build four unrelated collections of features. It is to create a cohesive professional creative environment with consistent workflows, shared infrastructure, and reliable project management.

Professional software is defined by how well it handles the entire workflow:

1. Create.
2. Organize.
3. Edit.
4. Refine.
5. Save and recover.
6. Exchange and reuse assets.
7. Export finished work.

KatZ Studio should build common foundations once and let each studio use them consistently.

## 2. Professional product benchmarks

The roadmap takes inspiration from the workflows and capabilities of established creative applications.

### Drawing — Krita, Clip Studio Paint and Adobe Photoshop

Professional strengths:
- Customizable brush engines.
- Pressure, tilt and rotation behavior.
- Layer groups, masks and blend modes.
- Selection and transformation tools.
- Reference images and reusable assets.
- Vector elements and text.
- Color management.
- Perspective assistants and resource systems.

### Animation — Toon Boom Harmony and Blender Grease Pencil

Professional strengths:
- Frame-by-frame animation.
- Onion skinning.
- Exposure sheets.
- Keyframe interpolation and curve editing.
- Rigging and deformers.
- Reusable characters and symbols.
- Camera movement.
- Scene compositing.

### Video — DaVinci Resolve and Adobe Premiere Pro

Professional strengths:
- Media bins and metadata.
- Non-destructive multitrack editing.
- Precise trim tools.
- Transitions, effects and keyframes.
- Proxy media.
- Multicamera editing.
- Professional color grading.
- Audio post-production.
- Configurable rendering and export.

### Music — FL Studio, Ableton Live and Ardour

Professional strengths:
- Fast MIDI editing.
- Full-song arrangement.
- Audio recording and warping.
- Sample management.
- Automation.
- Flexible mixer routing.
- Plugin processing.
- Comping and production-quality export.

### Shared lesson

These applications share many underlying capabilities:

- Selection and editing behavior.
- Undo and redo.
- Keyboard shortcuts.
- Timelines and keyframes.
- Asset management.
- Project recovery.
- File interoperability.
- Export and rendering.

These are opportunities to build consistent foundations across KatZ Studio.

## 3. Product investment priorities

The following ranking considers:
- How many workflows a feature improves.
- How frequently users need it.
- How much friction it removes.
- Its engineering cost and implementation complexity.

This is a product-priority ranking, not a claim that every feature is already implemented.

| Rank | Feature investment | Areas helped | Value |
|---:|---|---|---|
| 1 | Unified shortcuts, command search and tool discovery | All four | Very high |
| 2 | Shared selection, clipboard, undo and editing behavior | All four | Very high |
| 3 | Project reliability, backups and recovery | All four | Very high |
| 4 | Asset and media browser | All four | Very high |
| 5 | Timeline editing improvements | Animation, Video, Music | Very high |
| 6 | Non-destructive layers, masks and effects | Drawing, Animation, Video | Very high |
| 7 | Export presets and render management | All four | Very high |
| 8 | Better brush engine and drawing precision | Drawing | High |
| 9 | Sample browser and improved instruments | Music | High |
| 10 | Traditional 2D animation: cels, X-sheets, timing charts, onion skin and camera tools | Animation | High |
| 11 | Mixer meters, arrangement editing and stem export | Music | High |
| 12 | Video proxies, transitions and color tools | Video | High |
| 13 | VST3 processing and plugin state | Music | High, but costly |
| 14 | Advanced rigging, compositing and multicamera | Animation, Video | Medium–high |
| 15 | Collaboration, scripting and advanced AI tools | All four | Later |

### First strategic recommendation

The first major shared investment should be a unified command and shortcut system.

It offers benefits across all four studios and provides a foundation for discoverability and workflow consistency.

## 4. Studio-specific feature roadmaps

### Drawing Studio

Long-term capabilities:
- Brush dynamics and stabilization.
- Brush presets and asset packs.
- Selections and transformation tools.
- Layer groups and clipping.
- Masks and blend modes.
- Non-destructive adjustment layers.
- Vector shapes and text.
- Symmetry and perspective guides.
- Reference images.
- Color profiles.
- PSD and SVG interoperability.

### Animation Studio

Long-term capabilities:
- Traditional frame-by-frame drawing and cel-based animation.
- Drawing levels, reusable cels and exposure management.
- Horizontal timelines and professional vertical exposure sheets (X-sheets).
- Onion skinning, light tables and drawing registration.
- Keyframe and curve editor for object-based animation.
- Timing charts, key poses, breakdowns and in-betweens.
- Storyboards, scene, shot and cut organization.
- Anime production stages: layout, genga, second key animation, douga, cleanup and colouring.
- Character model sheets, turnarounds, expression sheets and colour palettes.
- Cartoon animation principles, including squash and stretch, anticipation, follow-through, overshoot and smear frames.
- Reusable character symbols, cut-out rigs, bones, pivots and deformers.
- Facial animation, mouth-shape libraries and lip-sync workflow.
- Camera tracks, multiplane parallax and scene compositing.
- Background, effects and foreground layers.
- Audio scrubbing and dialogue timing.
- Image-sequence, transparent animation and video export.

Detailed Cartoon and Japanese Anime implementation milestones, including acceptance criteria, are tracked in Section 10 of this roadmap.

### Video Studio

Long-term capabilities:
- Media bins and metadata.
- Multitrack selection and trim tools.
- Clip grouping and nesting.
- Transitions and titles.
- Clip effects and keyframes.
- Proxy generation.
- Waveform editing.
- Color correction and scopes.
- Multicamera editing.
- Captions.
- Render queue and export presets.

### Music Studio

Implemented foundation:
- [x] Piano Roll editing, including multi-note clipboard, duplication, keyboard shortcuts, undo and redo.
- [x] Multi-bar arrangement editing, automation lanes and non-destructive audio-clip editing.
- [x] Sample browser, custom drum samples and slicing.
- [x] Real-time channel meters and automation recording.
- [x] Live audio recording and imported WAV clip playback.
- [x] Individual instrument stems, all-instrument stem ZIP export and a dedicated audio-clips stem.
- [x] Sample-rate and WAV bit-depth controls.
- [x] VST3 hosting, scanning, routing, state restoration, live automation and offline rendering.

Remaining Music Studio work:
- [ ] Additional instruments and deeper preset coverage.
- [ ] Route audio clips through a dedicated mixer channel, with channel processing and independent stem behavior.
- [ ] Continue improving audio arrangement and editing workflows.
- [ ] Validate native-plugin export compatibility with real third-party plugin smoke tests.

Detailed Music Studio phases, milestone checklists, validation evidence and outstanding work are consolidated in Section 9 of this roadmap.
## 5. Shared platform roadmap

These capabilities should make the four studios feel like parts of one application.

### Workflow consistency
- Unified command system.
- Consistent keyboard shortcuts.
- Shared selection behavior.
- Consistent clipboard operations.
- Undo and history consistency.
- Workspace customization.

### Project reliability
- Autosave and recovery.
- Project backups.
- Project templates.
- Reliable project loading and migration.
- Performance profiling.
- Diagnostics and error reporting.

### Shared creative resources
- Reusable asset browser.
- Shared media management.
- Asset interoperability between studios.
- Reusable presets and resource libraries.
- Consistent file import and export behavior.

### Professional usability
- Accessibility.
- Documentation and discoverability.
- Performance improvements.
- Configurable workspaces.
- Reliable export and render management.

## 6. Recommended development sequence

The strategic sequence is:

1. Strengthen unified commands, shortcuts and tool discovery.
2. Standardize selection, clipboard, undo and editing behavior.
3. Continue improving project reliability and recovery.
4. Expand the shared asset and media browser.
5. Improve timeline editing across Animation, Video and Music.
6. Improve non-destructive editing, layers and effects.
7. Build consistent export presets and render management.
8. Advance each studio's specialist capabilities.
9. Invest in expensive professional features once the foundations are stable.

## 7. Features deliberately postponed

These are valuable, but should follow reliable core workflows:

- Collaborative cloud editing.
- Advanced AI generation.
- Full character-rigging systems.
- Advanced multicamera editing.

The priority is to make the four core creative workflows reliable and enjoyable before expanding into these expensive areas.

## 8. Product development principles

1. Build shared infrastructure where it genuinely benefits multiple studios.
2. Preserve each studio's specialist workflow and identity.
3. Prefer reliable, testable implementations over superficial feature counts.
4. Protect existing projects and maintain backward compatibility.
5. Support non-destructive editing wherever practical.
6. Make common operations discoverable and consistent.
7. Test complete workflows, not just isolated controls.
8. Keep performance and export quality central to development.
9. Update the master roadmap when product priorities change.
10. Maintain detailed implementation checklists in this master roadmap.

---

## Implementation status

### Completed shared foundations

- Unified shortcut registry and searchable Command Center.
- Shared selection, clipboard cloning and undo/history primitives.
- Project recovery foundations across Drawing, Animation, Video and Music.
- Shared asset-browser and media-handoff foundations.

### Video timeline — completed

- Modifier-based multi-clip selection.
- Group movement across tracks using one shared time offset.
- Group dragging excludes selected clips from snapping against each other.
- Locked-track protection and timeline-zero boundary handling.
- Group copy/paste preserving relative timing and track placement.
- Fresh clip and keyframe IDs for pasted copies.
- Repeated group paste and single-step undo for the complete group.

Automated verification at this milestone: 96/96 timeline tests, 6/6 Video multi-selection tests and 8/8 Video recovery tests passed. Production build succeeded; lint had zero errors and one existing VST3 Panel warning.

### Completed milestone — Video multi-clip commands

- Group-aware delete with all-or-nothing locked-track protection.
- Cut selected clips to the group clipboard, then delete them as one undoable edit.
- Ctrl/Cmd+X, Ctrl/Cmd+C, Ctrl/Cmd+V and Delete/Backspace integration.
- Toolbar Cut and Delete controls.
- Automated tests for multi-clip delete/cut, locked tracks, clipboard contents and undo.

Verification: 100/100 timeline tests passed.

### Completed milestone — group-aware ripple editing

- [x] Multi-clip ripple delete with merged time ranges.
- [x] Track mode applies selected ranges to their respective tracks.
- [x] All Tracks mode applies merged ranges across unlocked tracks.
- [x] Overlapping ranges are merged to prevent double deletion.
- [x] Keyframes are preserved when clips are split.
- [x] Locked selections are rejected atomically.
- [x] Multi-clip trim-end applies one bounded delta to the selected clips.
- [x] Ripple trim respects source-duration and minimum-duration limits.
- [x] Downstream ripple shifts are calculated from distinct selected end boundaries.
- [x] Locked tracks remain unchanged and live lock changes cancel the gesture.
- [x] One undo snapshot per group operation.

Verification: 108/108 timeline tests passed; production build succeeded.

### Completed milestone — Persistent Video clip grouping

- [x] Persistent optional group IDs on timeline clips, compatible with older projects.
- [x] Selecting a grouped clip expands selection to the complete group.
- [x] Modifier-click selects or deselects complete groups.
- [x] Group and Ungroup commands, including toolbar controls.
- [x] Group movement and group-aware timeline editing across tracks.
- [x] Group copy/paste preserves relative timing and track placement.
- [x] Pasted copies receive fresh group IDs without joining the source group.
- [x] Group-aware Cut and Delete with locked-track protection.
- [x] Group membership retained through project document cloning and JSON save/load.
- [x] Legacy projects without group IDs remain supported.
- [x] Automated regression coverage for membership, commands, paste identity, persistence and compatibility.

Verification: 108/108 timeline tests, 16/16 Video multi-selection and grouping tests, 8/8 Video recovery tests and 17/17 shortcut tests passed. Production build succeeded. Lint has zero errors and one existing VST3 Panel warning.

### Completed milestone — Video clip nesting baseline

- [x] Define nested sequence and timeline data structures.
- [x] Convert a selected group of media clips into one nested timeline clip.
- [x] Open and edit nested timelines, then return to the parent timeline.
- [x] Preserve child timing, track relationships, groups, keyframes, source offsets and audio references.
- [x] Preserve nested structures through project document save/load, autosave and recovery paths.
- [x] Resolve nested child video and audio sources at the parent playhead through the existing preview synchronization path.
- [x] Flatten nested media into the existing FFmpeg export request, preserving parent time offsets, track ordering, trimmed source windows, inherited transforms, opacity and volume animation, and audio enablement.
- [x] Add regression coverage for nesting, timing, trimmed source windows, inherited animation clocks and easing, multi-level track ordering, child audio, preview source selection, invalid references, cycle protection and project JSON compatibility.

Verification: 109/109 timeline tests and 33/33 Video multi-selection/nesting integration tests passed. The real FFmpeg nested export test passed, including video/audio streams, duration, inherited opacity, position, scale and volume animation. Production build succeeded. Lint has zero errors and one existing VST3 Panel warning. `git diff --check` passed.

Known limits: nesting is limited to four levels and 10,000 flattened clips. Strict resolution rejects missing sequence references, cycles, invalid timing and source windows outside the referenced sequence duration. Parent inheritance currently covers transform, opacity and volume keyframes; broader effect types remain future work.

### Completed milestone — Nested transforms and full rendering

- [x] Composite all simultaneously active visual tracks in the live preview, including nested child layers.
- [x] Apply parent transform, opacity and volume keyframes to nested child media.
- [x] Support trimmed nested source windows with correct timing and keyframe remapping.
- [x] Add end-to-end FFmpeg export tests that render nested visual and audio media and inspect the resulting file.
- [x] Verify multi-level nesting and parent/child track ordering with representative project fixtures.

### Completed milestone — Multi-track trim-start

- [x] Trim multiple selected clips from their left edges using one shared time offset across tracks.
- [x] Preserve each clip's timeline/source alignment and relative spacing.
- [x] Clamp the shared trim against timeline zero, source zero and every selected clip's 0.1-second minimum duration.
- [x] Respect nested-sequence source-window bounds and locked-track protection.
- [x] Commit the complete group trim as one undoable operation.
- [x] Add real pointer-handler regression coverage for shared offsets, boundary clamping and nested clips.

Verification: 113/113 timeline tests, 33/33 Video multi-selection/nesting tests, real FFmpeg nested export, production build and `git diff --check` passed. Lint has zero errors and one existing VST3 Panel warning.

### Completed milestone — Ripple-aware group trim-start

- [x] Preserve selected clip timeline starts while advancing source in-points and shortening durations.
- [x] Close downstream gaps using distinct selected end boundaries.
- [x] Support All Tracks and Current Track ripple scopes.
- [x] Leave locked downstream tracks unchanged.
- [x] Preserve one-step undo history.
- [x] Respect source-zero, nested-sequence and minimum-duration bounds.
- [x] Cover both ripple scopes and locked-track behavior with real pointer-handler tests.

Verification: 113/113 timeline tests and 33/33 Video nesting tests passed. Production build succeeded and `git diff --check` passed. Lint has zero errors and one existing VST3 Panel warning.

### Completed milestone — Visual clip fades

- [x] Add adjustable Fade In and Fade Out controls for visual clips.
- [x] Apply fade envelopes in the live preview, combined with clip opacity animation.
- [x] Preserve fade settings when flattening nested sequences for export.
- [x] Apply fade-in and fade-out opacity envelopes in FFmpeg rendering.
- [x] Verify rendered fades using pixel samples from a real nested FFmpeg export.

Verification: 114/114 timeline tests and 34/34 Video multi-selection/nesting tests passed. The real FFmpeg nested export passed, including fade-in, fade-out, inherited opacity, position, scale and volume animation. Production build succeeded. Lint has zero errors and one existing VST3 Panel warning. `git diff --check` passed.

### Completed Video timeline milestones

- [x] Cross-dissolves, fade-through-black and directional wipes.
- [x] Editable title clips with styling, live preview, nesting and FFmpeg export.
- [x] Non-destructive clip effects and keyframes.
- [x] Proxy generation and media relinking.
- [x] Color correction and scopes.
- [x] Render queue and export presets.


### Completed milestone — KatZ Studio 0.5.0 release (10 December 2026)

- [x] Published version 0.5.0 with Linux x64, Windows x64 installer and portable builds, macOS Intel x64 and Apple Silicon ARM64 packages.
- [x] Added the shared Asset Browser and supported cross-workspace asset handoff.
- [x] Added the searchable Command Center and unified shortcut registry.
- [x] Expanded Drawing Studio selection, clipboard, history and layer appearance workflows.
- [x] Expanded Video Studio multi-clip editing, transitions, nested sequences, color scopes and render-queue workflows.
- [x] Added the native encrypted desktop Music Studio vault using ML-KEM-1024, HKDF-SHA-512 and AES-256-GCM, with Scrypt-based passphrase protection.
- [x] Added encrypted Music Studio autosaves, independent recovery snapshots, project export and portable vault backup/restore.
- [x] Made the Blossom light theme the default for fresh installations while preserving other existing saved themes.
- [x] Improved mobile navigation, workspace sizing and touch targets.
- [x] Updated the public website with the 0.5.0 features and downloads.
- [x] Added animated mixer-meter and timeline-playhead illustrations to the website, with reduced-motion support.

### Strategic investment status after 0.5.0

- **Unified commands and discovery — foundation complete.** The Command Center and shortcut registry exist; contextual shortcut coverage in individual tools remains.
- **Shared editing behavior — foundation complete, specialist workflows advancing.** Shared selection, clipboard and history primitives are implemented. Piano Roll note copy/paste, duplication, keyboard handling and undo/redo are complete.
- **Project reliability — foundations complete.** Recovery foundations span the studios, and Music Studio has its encrypted desktop vault. Reliability, migration and recovery coverage should continue to expand.
- **Asset and media browser — foundation complete.** The Asset Browser and supported media handoff are implemented; richer management capabilities remain future work.
- **Timeline editing — major Video milestone complete.** Video grouping, nesting, ripple editing and related workflows are implemented. Music now has non-destructive audio clips with live playback and offline export; mixer-channel routing remains. Animation timeline workflows still need specialist improvements.
- **Non-destructive editing — partially complete.** Video clip effects and keyframes, Drawing layer opacity and blend modes, and Music audio-clip trims/gain/fades are available. Broader masks and adjustment-layer workflows remain.
- **Export and rendering — advanced Music foundation complete; wider work remains.** Music supports WAV/FLAC mix export, selected-bar export, instrument stems, audio-clip stems, sample-rate/bit-depth controls and offline VST3 processing. Video render-queue and export-preset work is implemented; broader cross-studio export workflows can continue to improve.
- **Drawing and Animation specialist tools — ongoing.** Continue toward the long-term capabilities in their studio roadmaps.
- **Music instruments and sample management — foundation complete.** Sample browsing, slicing and presets are implemented; additional instruments remain.
- **Video specialist capabilities — substantially advanced.** Proxy/relinking, transitions, color tools and render management are checked off in the Video milestone list.
- **VST3 — live and offline hosting implemented.** Inspection, scanning, instantiation, native audio processing, mixer routing, editor/state restoration, live parameter automation and offline WAV/FLAC/stem rendering are implemented. Automated integration coverage exists; real third-party plugin export smoke tests remain advisable.
- **Collaboration, advanced AI and expensive rigging/multicamera systems — postponed.** Keep these behind reliable core workflows.

### Completed milestone — Music offline rendering and audio-clip exports

- [x] Host native VST3 plugins in separate offline render sessions for WAV/FLAC and instrument-stem exports.
- [x] Restore plugin state and process MIDI plus sample-offset parameter automation during offline rendering.
- [x] Process native plugin audio before render-tail measurement and trimming.
- [x] Include imported audio clips in full-mix WAV/FLAC exports.
- [x] Preserve clip arrangement positions, source trims, gain and fades in full-song and selected-bar renders.
- [x] Export audio clips as a separate WAV stem and include that stem in the all-stems ZIP.
- [x] Add automated model, timing, fade, export-routing and VST3 integration coverage.

Automated tests and the production build pass. A real desktop export smoke test with imported audio and third-party VST3 plugins is still advisable.

### Completed milestone — Audio clip mixer integration

- [x] Add a backward-compatible Audio Clips mixer channel to new and existing projects.
- [x] Expose channel volume, pan, mute/solo, delay/reverb sends and live metering.
- [x] Route live audio clip playback and offline clip rendering through the dedicated channel.
- [x] Preserve non-destructive source trims, fades and per-clip gain.
- [x] Keep instrument stems and the Audio Clips stem isolated, without duplicate audio.
- [x] Add regression tests for model parsing, mixer routing, automation, metering and exports.

Automated Music tests, production build and lint pass. Real Electron desktop export and vault lock/unlock smoke testing remains open.

### Next Music validation milestone — Desktop audio export smoke testing

- [ ] Import WAV assets in the Electron desktop app and verify playback through the Audio Clips mixer channel.
- [ ] Check channel volume, pan, mute/solo and delay/reverb sends during playback.
- [ ] Smoke-test full-mix, selected-bar, four instrument-stem and Audio Clips stem exports.
- [ ] Verify all-stems ZIP contents and confirm no duplicate or missing audio.
- [ ] Repeat export checks after vault lock and unlock.
- [ ] Smoke-test offline rendering with real third-party VST3 plugins where available.

The broader cross-studio priority remains non-destructive masks and adjustment-layer workflows. Use the detailed studio implementation sections in this master roadmap when selecting scope.
This file is the master strategic roadmap for the entire KatZ Studio application.

---

## 9. Music Studio — detailed implementation roadmap

**Consolidated source:** Music Studio roadmap, last updated 11 December 2026. The following preserves its implementation phases, completed milestones, validation results, compatibility notes and outstanding priorities.

### Current foundation — implemented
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

### Phase 1 — Piano Roll workflow
- [x] Right-click note deletion
- [x] Drag notes to change pitch and position
- [x] Resize notes by dragging their edges
- [x] Snap-to-grid options
- [x] Quantize selected notes
- [x] Multi-note selection
- [x] Copy, paste and duplicate notes
- [x] Dedicated velocity lane
- [x] Keyboard shortcuts

### Phase 2 — Arrangement
- [x] Drag and swap clips between bars
- [x] Resize and trim clips
- [x] Select and duplicate multiple clips
- [x] Loop start and end markers
- [x] Add and remove bars
- [x] Automation lanes across the arrangement

### Phase 3 — Instruments
- [x] ADSR envelope controls
- [x] Additional synthesizer voices
- [x] Layered oscillators
- [x] Instrument presets
- [x] Built-in and custom preset browser
- [x] Drum sample browser and slicing

#### Completed milestone — Expanded built-in synth palette

- [x] Add Sub Bass, Brass, Reed and Metallic FM synthesis voices.
- [x] Add Deep Sub, Analog Brass, Reed Organ and Metallic Chime presets.
- [x] Add Acid Bass and Soft Flute presets using the existing synthesis modes.
- [x] Expose the new synthesis voices in the Instrument editor.
- [x] Preserve legacy voice identifiers and fallback behavior for unknown saved values.
- [x] Add regression coverage for oscillator architecture, optional layering, preset catalog and voice parsing.
- [x] Derive the Mixer channel count from its rendered channel list.

### Phase 4 — Mixer and effects
- [x] Real-time channel and master level meters (peak/RMS dBFS, peak hold and clipping indicator)
- [x] Three-band master equalizer
- [x] Master compressor
- [x] Per-channel delay and reverb sends
- [x] Send and return buses
- [x] Master EQ and compressor chain
- [x] Automation recording


#### Completed milestone — Real-time metering and level monitoring

- [x] Live peak and RMS dBFS readings for Kick, Snare, Hi-hat, Melody and Master.
- [x] Peak-hold marker with one-second hold.
- [x] Latched clipping indicators with individual reset controls.
- [x] Channel analyser taps preserve panning, delay and reverb sends.
- [x] Master analyser observes the final compressor and VST3 output path.
- [x] Meter sampling stops cleanly when its component unmounts or its analyser changes.
- [x] Automated signal calculation, sampler lifecycle and mixer graph integration tests.
- [x] Production build and lint validation.


#### Completed milestone — Automation WRITE recording

- [x] Arm and disarm WRITE recording from the Automation panel.
- [x] Record master volume, four channel volumes, four channel pan controls and synth filter cutoff.
- [x] Write points against the live 128-step arrangement playhead.
- [x] Replace points at the same step and keep lane points sorted.
- [x] Record only when WRITE is armed, playback is active and the changed control matches the selected target.
- [x] Commit each control change and its automation point in the same project-history update.
- [x] Add automated recording and Music Studio integration tests.


### Phase 5 — VST3 hosting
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

#### VST3 real-time transport hardening

- [x] Match processed audio blocks to sequence IDs and play them in order.
- [x] Bound completed and dry-fallback block queues.
- [x] Use the original mixer signal when processing misses its output deadline.
- [x] Drop late blocks instead of inserting them mid-playback.
- [x] Surface native processing failures in Music Studio.
- [x] Test delayed, reordered, duplicate, malformed and overflowing responses.
- [x] Preserve sample-accurate MIDI event offsets in the worklet.

#### Completed milestone — Offline VST3 rendering

- [x] Start a native offline plugin session separate from the live host and restore the current saved plugin state.
- [x] Render native plugin audio for full-mix WAV/FLAC and instrument-stem exports.
- [x] Send instrument MIDI note events and sample-offset parameter automation to the native host.
- [x] Process audio using the plugin's negotiated native block size.
- [x] Process plugin audio before measuring silence and trimming the final render tail.
- [x] Close offline sessions after rendering and during application shutdown.
- [x] Add automated coverage for offline session isolation, state restoration, block size, MIDI, automation, IPC trust and cleanup.

The renderer integration tests validate the VST3 processing lifecycle, offline session isolation, state restoration, block size, MIDI, automation, IPC trust and cleanup. The automated Electron smoke test additionally validates loading the Steinberg AGain SDK sample into the native host and exporting through the offline VST3 processing path.

#### Completed milestone — Native VST3 sample-plugin compatibility (Steinberg AGain)

- [x] Identify the SDK base implementation of `IAudioProcessor::setProcessing()` returning `kNotImplemented` when a plugin does not override the optional notification.
- [x] Accept `kNotImplemented` from `setProcessing(true)` without treating it as a startup failure; continue to reject other non-success results.
- [x] Add a regression test for the accepted result and retained processing shutdown lifecycle.
- [x] Build the native VST3 host targets with the updated processing lifecycle.
- [x] Discover and load the installed Steinberg AGain VST3 sample in the isolated Electron export test.
- [x] Capture and validate a full-mix WAV through the offline VST3 rendering path with AGain loaded.

AGain is Steinberg's SDK sample effect, not an independently developed third-party vendor plugin. This milestone validates the sample plugin's native host startup and offline export path; broader third-party compatibility testing remains outstanding.

### Phase 6 — Professional workflow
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

#### Completed milestone — Music Studio 0.5.0 encrypted desktop vault

- [x] Native desktop vault integrated into the Music Studio workflow.
- [x] ML-KEM-1024 key encapsulation with HKDF-SHA-512 key derivation and AES-256-GCM authenticated encryption.
- [x] Scrypt-based passphrase protection for the wrapped private key.
- [x] Encrypted project autosaves and independent encrypted recovery snapshots.
- [x] Encrypted project export and portable encrypted vault backup/restore.
- [x] Vault locks on application restart and requires the passphrase to unlock.
- [x] Electron desktop mode fails closed when the native vault bridge is unavailable instead of silently falling back to plaintext autosaves.
- [x] Browser mode remains available with local unencrypted project storage and an availability warning.

The cryptographic implementation has not received an independent external security audit. Users should maintain separate backups of important projects.

#### Completed milestone — Piano Roll clipboard and keyboard workflow

- [x] Copy selected MIDI notes to a dedicated note clipboard.
- [x] Paste notes while preserving relative timing, pitch offsets, duration and velocity.
- [x] Duplicate one note or a multi-note selection without modifying the source notes.
- [x] Assign fresh note IDs to every pasted or duplicated note.
- [x] Integrate context-sensitive Piano Roll shortcuts with the shared shortcut registry.
- [x] Keep shortcuts from firing while the user is entering text in an input or editing a text field.
- [x] Make each paste or duplicate operation one coherent undoable action.
- [x] Support undo and redo without losing note timing, pitch, duration or velocity.
- [x] Add automated tests for single-note and multi-note operations, clipboard isolation, fresh IDs, placement, undo and redo.

#### Completed milestone — Stem export and render format settings

- [x] Export an individual mixer channel as a stereo WAV stem.
- [x] Export Kick, Snare, Hat and Melody stems together as a ZIP archive.
- [x] Route single-stem and all-stems export through the same offline-render isolation path.
- [x] Export the selected stem even when that channel is muted in the live mix; ignore unrelated solo selections while isolating a stem.
- [x] Preserve per-channel pan, volume, delay/reverb sends and the shared master processing chain.
- [x] Select 44.1, 48 or 96 kHz output sample rate for WAV and FLAC rendering.
- [x] Select 16-, 24- or 32-bit integer PCM for WAV output; FLAC remains encoded by the existing 16-bit encoder.
- [x] Add byte-level WAV and ZIP integrity tests and stem-render integration checks.

#### Completed milestone — Audio clip arrangement and offline export

- [x] Store imported WAV assets separately from project JSON in integrity-checked chunks.
- [x] Support encrypted audio-asset storage through the Electron Music Studio vault.
- [x] Represent clips non-destructively with arrangement position, source start/end, gain and fade metadata.
- [x] Import, add, move, trim, split, adjust, select and remove audio clips in the arrangement workflow.
- [x] Decode and schedule audio clips during live arrangement playback.
- [x] Include audio clips in full-song WAV/FLAC mix exports.
- [x] Include clips in selected-bar renders, including clips crossing the bar boundary with their source offset and fade progress preserved.
- [x] Export a dedicated Audio Clips WAV stem and include it in the all-stems ZIP.
- [x] Add automated coverage for asset storage, project validation, playback envelopes, buffer clearing, render timing, fades and export routing.

#### Completed milestone — Audio clip mixer integration

- [x] Add a backward-compatible `audioClips` mixer channel to new and existing projects.
- [x] Route live audio clips through dedicated channel gain, pan, mute/solo, delay/reverb sends and analyser.
- [x] Expose Audio Clips mixer controls and live peak/RMS/clipping metering.
- [x] Support volume and pan automation for the Audio Clips channel.
- [x] Route full-mix, selected-bar and Audio Clips stem renders through the dedicated channel while preserving non-destructive clip trims and fades.
- [x] Keep Kick, Snare, Hat and Melody stems isolated from the Audio Clips stem and include the Audio Clips stem once in the all-stems ZIP.
- [x] Add regression coverage for mixer defaults, legacy project parsing, stem isolation, automation, metering and offline routing.

The 94 core Music tests and associated audio, MIDI, metering, automation and VST3 suites have passed. The production build and lint pass. Electron desktop export validation is automated in `scripts/test-music-export-e2e.mjs` and exposed as `npm run test:music-export-e2e`. It verifies imported WAV assets, playback, all five mixer channels and their controls, full-mix WAV/FLAC, selected-bar WAV, Kick and Audio Clips stems, all five ZIP entries, encrypted vault lock/unlock and a post-unlock export.

The latest VST3 validation passed 18 audio worklet tests, 24 audio integration tests, 4 scanner tests and 6 scanner integration tests. The Electron E2E now also discovers and loads the Steinberg AGain SDK sample into the native VST3 host and captures a valid full-mix WAV through the offline VST3 export path. The native bridge accepts `kNotImplemented` for the optional `setProcessing(true)` notification while retaining failure handling for other error results. The E2E completed successfully rather than skipping the AGain test.

#### Updated next priorities

1. **Third-party VST3 compatibility validation.** Test an independently developed vendor VST3 plugin on a supported native desktop environment. Verify native host loading, real-time audio processing, parameter updates, plugin state restoration and offline full-mix and stem exports. The Steinberg AGain SDK sample has passed the current WSL native-host startup and offline-export smoke test, but does not replace this vendor-plugin validation.

The desktop export paths, encrypted-vault round trip, mixer controls and expanded built-in synth palette listed above have passed their current automated checks.

### Completed milestone — Independent vendor VST3 effect compatibility (TAL-Reverb-4)

**Verified:** 11 December 2026
**Plugin:** TAL-Reverb-4 v4.0.4 by TAL-Togu Audio Line
**Test platform:** Linux x86-64 / WSL desktop E2E

The first independent vendor-developed VST3 effect has passed the KatZ Studio desktop integration test.

Verified capabilities:

- Native plugin scanning, identification, instantiation, and loading.
- Stereo main-input effect processing in the native VST3 host.
- Wet and Dry parameter discovery, automatable metadata, and parameter updates.
- Component and controller state saving and restoration, with Wet/Dry values verified after direct restoration.
- Project-level state persistence across native plugin unload and reload.
- Live processing of 96 audio blocks through the VST3 bridge, with output compared against a dry signal baseline.
- Offline full-mix and Kick-stem rendering with processed output compared against unprocessed baselines.
- The existing Steinberg AGain sample-plugin checks still pass alongside the TAL test.

**VST3 state compatibility note:** TAL returns `kNotImplemented` from `IEditController::setComponentState`. The host now tolerates `kNotImplemented` and `kResultFalse` for this optional restoration callback while still requiring component state restoration and the controller's own state restoration to succeed. The E2E verifies the resulting Wet and Dry values rather than treating the callback return code alone as proof of successful restoration.

**Verification results:**

- 18 VST3 audio worklet tests passed.
- 25 VST3 audio integration tests passed.
- 4 VST3 scanner tests passed.
- 6 VST3 scanner integration tests passed.
- ESLint passed.
- Native VST3 host rebuild passed.
- Full Music desktop export E2E passed, including WAV, FLAC, selected-bar export, Audio Clips and Kick stems, stems ZIP, vault lock/unlock, TAL-Reverb-4, and Steinberg AGain.

**Scope and limitations:** This milestone verifies TAL-Reverb-4 v4.0.4 on Linux x86-64. It does not certify other vendor plugins, other TAL versions, or Windows/macOS behavior. TAL's auxiliary sidechain input remains inactive; actual sidechain signal routing is not covered or claimed as supported.

#### Follow-up priorities after the first vendor-plugin milestone

- Validate additional independent vendor VST3 effects and instruments, including Windows and macOS native desktop builds.
- Implement and test active auxiliary/sidechain input routing and multibus processing.
- Add gain-staged effect headroom and clipping tests at normal operating levels and deliberate overload levels. The current 100%-Wet live stress test produced a peak above unity, so this behavior deserves dedicated validation.

---

## 10. Animation Studio — Cartoon & Japanese Anime Production Roadmap

**Status:** Planned specialist development. This section expands the existing Animation Studio into a production environment for hand-drawn cartoons, Japanese anime, cut-out animation and hybrid 2D workflows.

### Existing foundation and compatibility

The current Animation Studio provides object-based animation with rectangle, ellipse, text and image objects; transform keyframes; easing; Bézier motion paths; playback; object/keyframe ghost previews; and animation exports.

These features must remain supported. Traditional cel animation should be added as a complementary animation system rather than forcing frame-by-frame drawings into the existing object-transform model.

**Core design principle:** Support three workflows within one studio:
- Traditional frame-by-frame, drawing-on-cel animation.
- Cut-out and rig-based character animation.
- Hybrid animation combining hand-drawn cels, reusable character parts, effects and keyframed objects.

All three should share project management, timing, audio, camera, compositing, history and rendering foundations.

### Milestone 1 — Traditional 2D animation and cel engine

- [ ] Add a backward-compatible frame-based animation data model.
- [ ] Introduce animation layers and drawing levels with independently managed drawings.
- [ ] Create, duplicate, delete, rename, reorder and reuse individual drawings.
- [ ] Add exposure cells that specify which drawing is displayed and for how many frames.
- [ ] Support held drawings, repeated exposures, blank frames and drawing substitutions.
- [ ] Support common animation timing patterns, including drawings held for one, two or three frames, without forcing a particular cadence.
- [ ] Add frame-by-frame drawing creation and editing.
- [ ] Provide synchronized horizontal timeline and vertical X-sheet views.
- [ ] Allow selecting, copying, moving, trimming, extending and replacing exposure ranges.
- [ ] Add frame stepping, playback, looping, work-area markers and playback-speed controls.
- [ ] Support configurable project frame rates and canvas dimensions.
- [ ] Preserve independent drawing identities when duplicating or reusing exposures.
- [ ] Integrate with project save/load, autosave, recovery, undo and redo.

### Milestone 2 — Onion skin, light table and drawing assistance

- [ ] Display previous and following drawings as separate onion-skin groups.
- [ ] Configure the number of preceding and following frames.
- [ ] Configure previous/next colours, opacity and visibility independently.
- [ ] Add light-table controls for viewing multiple surrounding drawings.
- [ ] Add drawing registration guides, centre marks, safe areas and alignment references.
- [ ] Support temporary reference drawings that do not appear in the final render.
- [ ] Make it easy to compare character proportions, movement arcs and drawing placement.
- [ ] Support configurable drawing overlays without modifying original artwork.
- [ ] Keep onion-skin and light-table overlays separate from exported frames.

### Milestone 3 — Anime storyboard and production pipeline

- [ ] Add storyboard panels with thumbnails, notes, dialogue, action descriptions and estimated timing.
- [ ] Organize projects into scenes, cuts/shots and animation sequences.
- [ ] Connect storyboard panels to their corresponding animation scenes.
- [ ] Add layout and camera-composition stages.
- [ ] Support Genga (原画) key-animation drawings.
- [ ] Support second key-animation corrections and refinement.
- [ ] Support Douga (動画) in-between and final drawing production.
- [ ] Add cleanup and colouring stages.
- [ ] Track drawing and shot production status without making the workflow dependent on a team.
- [ ] Support review notes, revisions and alternate drawing versions.
- [ ] Link production stages to exposure-sheet timing and scene playback.

### Milestone 4 — Professional timing and animator tools

- [ ] Add timing charts between key poses.
- [ ] Identify key poses, breakdowns and in-between drawings.
- [ ] Display frame spacing and intended motion progression.
- [ ] Support stepped, held and variable exposure timing.
- [ ] Add adjustable playback and timing review.
- [ ] Provide motion-arc and pose-comparison references.
- [ ] Support reusable timing patterns and exposure templates.
- [ ] Make it easy to inspect and adjust slow-ins, slow-outs, holds and fast action.
- [ ] Keep drawing timing independent from object-transform keyframe interpolation.

### Milestone 5 — Character model sheets and anime assets

- [ ] Add character model-sheet documents.
- [ ] Support front, side, rear and three-quarter views.
- [ ] Add expression sheets and reusable facial poses.
- [ ] Add reusable eye, mouth, hand and body-part drawing libraries.
- [ ] Support mouth-shape and viseme libraries for dialogue.
- [ ] Store character-specific colour palettes and line-style references.
- [ ] Add reusable poses, turnarounds and reference boards.
- [ ] Allow character assets to be reused across scenes without copying and drifting from the original source.
- [ ] Provide optional guides for consistent head proportions, body proportions and facial placement.

### Milestone 6 — Cartoon animation and expressive motion

- [ ] Add animator-friendly squash and stretch controls.
- [ ] Support anticipation, follow-through, overlapping action and overshoot.
- [ ] Add motion arcs and pose-to-pose review.
- [ ] Support smear drawings, multiples and motion accents for fast movement.
- [ ] Add pose holds and adjustable timing for comedic and expressive beats.
- [ ] Provide reusable cartoon action cycles, including walk, run, jump and blink cycles.
- [ ] Support expressive facial animation and body-language poses.
- [ ] Keep these tools optional and editable rather than applying destructive automatic motion.

### Milestone 7 — Character rigging and cut-out animation

- [ ] Add reusable character-part assemblies.
- [ ] Support parent/child layer relationships and independent pivots.
- [ ] Add bone-based character rigs.
- [ ] Support inverse kinematics for suitable limbs and articulated parts.
- [ ] Add controllable deformers and mesh/warp tools where appropriate.
- [ ] Support reusable rig controls, poses and animation cycles.
- [ ] Support facial rigs and interchangeable mouth and eye drawings.
- [ ] Allow hand-drawn drawings and rigged parts to coexist in a scene.
- [ ] Preserve source artwork and allow rigged animation to be revised non-destructively.

### Milestone 8 — Dialogue, audio and lip-sync

- [ ] Add dialogue and audio tracks to animation scenes.
- [ ] Display audio waveforms alongside the timeline and X-sheet.
- [ ] Support frame-accurate audio scrubbing.
- [ ] Add dialogue, phoneme and mouth-shape timing markers.
- [ ] Provide editable mouth-shape libraries for different character designs.
- [ ] Support manually timed lip-sync.
- [ ] Add optional assisted phoneme/viseme timing suggestions.
- [ ] Allow animators to adjust and replace suggested mouth shapes manually.
- [ ] Support dialogue, music and sound-effect synchronization during playback and export.

### Milestone 9 — Camera, backgrounds and anime compositing

- [ ] Add scene camera tracks with pan, tilt, zoom and rotation.
- [ ] Support camera keyframes, easing and motion paths.
- [ ] Add multiplane backgrounds and parallax movement.
- [ ] Support separate character, background, foreground and effects layers.
- [ ] Add compositing masks, blending and opacity controls.
- [ ] Add controllable lighting, shadows, glow, blur and depth effects.
- [ ] Provide anime-style effects layers for speed lines, impact frames, particles and motion accents.
- [ ] Support reusable background and effects assets.
- [ ] Preview scene compositing at the final output dimensions and frame rate.
- [ ] Preserve editable source layers and non-destructive effect settings.

### Milestone 10 — Production rendering and delivery

- [ ] Export image sequences with configurable naming and numbering.
- [ ] Support transparent-background exports where the selected format permits.
- [ ] Export animated GIF and supported video formats.
- [ ] Support audio-enabled scene and sequence exports.
- [ ] Add reusable render presets for common animation delivery requirements.
- [ ] Support scene- and shot-level rendering.
- [ ] Add batch rendering and render progress/error reporting.
- [ ] Validate that exported timing matches the exposure sheet and project frame rate.
- [ ] Preserve project assets, drawing references and required dependencies when packaging projects.

### Animation Studio quality and acceptance criteria

- [ ] Existing object-based animation projects continue to open and render correctly.
- [ ] Cel-based projects save, reload, autosave and recover without losing drawings or exposure timing.
- [ ] Drawing substitutions and duplicated cels do not accidentally modify their source drawings.
- [ ] X-sheet and horizontal timeline edits always produce the same frame timing.
- [ ] Onion-skin and light-table overlays never appear in final exports unless explicitly requested.
- [ ] Frame evaluation is deterministic at a given project time and frame rate.
- [ ] Undo and redo correctly restore drawing, exposure, timing and layer operations.
- [ ] Playback and export use the same drawing exposure and scene-timing rules.
- [ ] Automated tests cover data-model boundaries, project compatibility, timing, rendering and recovery.
- [ ] End-to-end tests cover a complete short hand-drawn scene, a cut-out character scene and a hybrid scene.
- [ ] Performance is tested on longer scenes with many drawings and layers.

### Recommended first implementation

Start with **Milestone 1: Traditional 2D animation and cel engine**, together with the essential onion-skin and light-table foundations from Milestone 2.

The first useful release should let an animator create drawings, place them into exposures, switch between X-sheet and horizontal timeline views, scrub and play the result, and save/reopen the project reliably.

Do not start with automatic in-between generation or advanced rigging. A dependable drawing-and-exposure workflow is the foundation for both cartoon and anime production.
