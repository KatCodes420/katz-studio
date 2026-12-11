# KatZ Studio — Professional Feature Benchmark & Master Roadmap

Updated: 10 December 2026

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
| 10 | Animation exposure sheet, curves and camera tools | Animation | High |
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
- Frame and exposure-sheet editing.
- Onion-skin controls.
- Keyframe and curve editor.
- Camera tracks.
- Audio scrubbing.
- Reusable symbols.
- Character rigging and deformers.
- Lip-sync workflow.
- Compositing.
- Image-sequence and video export.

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

Detailed Music Studio milestones and implementation tracking are maintained in [MUSIC_STUDIO_ROADMAP.md](./MUSIC_STUDIO_ROADMAP.md).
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
10. Maintain detailed implementation checklists in the individual studio roadmaps.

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

The broader cross-studio priority remains non-destructive masks and adjustment-layer workflows. See the specialist studio roadmaps before selecting their implementation scope.
## Related roadmaps

- [Music Studio Roadmap](./MUSIC_STUDIO_ROADMAP.md)

This file is the master strategic roadmap for the entire KatZ Studio application.
