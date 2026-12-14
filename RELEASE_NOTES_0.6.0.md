# KatZ Studio 0.6.0

**Release preparation — 14 December 2026**

KatZ Studio 0.6.0 expands the traditional 2D animation workflow and introduces a more flexible modular studio experience. It also carries forward the Music Studio, Video Studio, and desktop improvements from the 0.5.x series.

> **Publication status:** These notes are prepared for the `v0.6.0` release. The desktop release workflow creates a draft GitHub release when the tag is pushed. The installers become publicly available after the draft is published.

## Highlights

### Traditional 2D animation and shot production

- Editable cel tracks and exposure-sheet workflows for arranging drawings over time.
- Storyboard shot links that connect a shot to its relevant animation drawings.
- Shot-based sequence preview across the selected shot duration.
- Navigation between linked key poses, including distinct stops for separate exposures of a reused drawing.
- Preview interpolation between adjacent key poses while respecting each pose's exposure hold.
- Pair mode remains available for previewing a single transition independently of the full shot.
- Generated Douga / in-between drawings are kept distinct from source key poses when building a key-pose sequence.
- Onion-skin and light-table tools for comparing drawings across frames.
- Track locking and drawing-production organization.

### Drawing and character workflows

- Character sheets for turnarounds, poses, expressions, and visemes.
- Palette-linked color regions and region propagation workflows.
- Mask-based coloring and bucket-fill support.
- Dedicated smear-frame editing.
- Cartoon movement controls for timing and actions such as squash and stretch, anticipation, overshoot, and follow-through.

### Rigging and skinning

- Bone hierarchy and rig-bound artwork workflows.
- Automatic skin-weight generation and weight transfer.
- Point-based weight painting and editing.
- Inverse-kinematics constraints and animated pose channels.
- Mesh deformation tools for rig-driven artwork.

### Modular studio management

- Optional Drawing, Animation, Music, and Video studio modules.
- Module enablement and disablement from the workspace.
- Backup-aware module removal, with backup verification before uninstall.
- Supported reinstall and restore flows for backed-up module data.
- Shared access to creative assets and studio actions.

### Music Studio improvements carried forward

The 0.6.0 release retains the 0.5.5 Music Studio improvements:

- Non-destructive audio-clip editing, including trimming, splitting, gain, and fades.
- Dedicated mixer channel workflows and automation.
- Stem export support.
- Expanded VST3 plugin scanning, parameter workflows, and offline rendering.
- Encrypted Music Vault storage and backup workflows, using ML-KEM-1024, HKDF-SHA-512, and AES-256-GCM in the supported encrypted-storage path.

### Video Studio and desktop improvements carried forward

- Video timeline and shared-media workflows.
- Proxy-media support, preview improvements, and media relinking.
- Additional workspace preferences and media tools.
- Linux XDG storage handling and copy-based migration of existing local data.
- Desktop packaging and module distribution improvements.

## Desktop packages

The release workflow is configured to build the following artifacts:

| Platform | Artifact |
| --- | --- |
| Windows x64 installer | `KatZ.Studio.Setup.0.6.0.exe` |
| Windows x64 portable | `KatZ.Studio.0.6.0.exe` |
| Linux x64 | `KatZ.Studio-0.6.0.AppImage` |
| macOS Intel x64 | `KatZ.Studio-0.6.0-x64.dmg` |
| macOS Apple Silicon ARM64 | `KatZ.Studio-0.6.0-arm64.dmg` |

The GitHub Actions workflow creates a draft release from these artifacts. Publish the draft to make the downloads available to everyone.

## Platform notes

- **Windows:** The application is not code-signed; Windows SmartScreen may show a warning.
- **macOS:** The application is not notarized; macOS may require approval in Privacy & Security.
- **Linux:** Make the AppImage executable before launching it. FFmpeg and ffprobe are needed for supported media workflows.

## Validation

The local validation completed during release preparation included:

- `npx eslint src/components/AnimationStudio.tsx`
- `npm run lint`
- `npm run build`
- `git diff --check`
- `npm run test:animation-e2e`

The animation Electron end-to-end suite passed, including the multi-key shot-sequence preview, adjacent pose transitions, key-pose navigation, sequence playback, and continued availability of pair-preview mode.

## Release links

- [GitHub Releases](https://github.com/KatCodes420/katz-studio/releases)
- [KatZ Studio source repository](https://github.com/KatCodes420/katz-studio)
- [Issue tracker](https://github.com/KatCodes420/katz-studio/issues)
