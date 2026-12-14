# KatZ Studio

**Draw · Animate · Edit · Compose**

KatZ Studio is a local-first creative desktop workspace for making artwork, building traditional 2D animation, composing music, and editing video. The studios share a home, while projects and media stay on your computer.

**Application version: 0.6.0 — released 14 December 2026**

The 0.6.0 release notes are ready. Desktop installers are produced by the tagged GitHub Actions release workflow and attached to the GitHub release. Check [GitHub Releases](https://github.com/KatCodes420/katz-studio/releases) for publication status and downloads.

- [What's new in 0.6.0](RELEASE_NOTES_0.6.0.md)
- [Project website](https://katcodes420.github.io/katz-studio/)
- [Source code](https://github.com/KatCodes420/katz-studio)
- [Report a problem](https://github.com/KatCodes420/katz-studio/issues)

## What's new in 0.6.0

This release focuses on a fuller animation-production workflow and a more modular creative workspace.

- **Traditional 2D animation:** work with editable cels, exposure sheets, frame timing, onion skinning, and light-table views.
- **Shot-based animation:** link drawings to storyboard shots, move between key poses, scrub a shot across its full duration, and preview the transitions between successive poses.
- **Production stages:** organize key drawings and generated in-betweens through the Genga, second-key, Douga, and cleanup stages.
- **Character development:** build character sheets with turnarounds, poses, expressions, and viseme artwork.
- **Animation tools:** create smear frames, adjust cartoon timing, and work with rigging, skinning, mesh deformation, and inverse-kinematics controls.
- **Color workflows:** use palette-linked regions and masks for more controlled coloring.
- **Modular studios:** manage Drawing, Animation, Music, and Video studio modules, with backup-aware removal and restoration workflows.
- **Shared creative workspace:** move between studio tools and shared assets without splitting the work across unrelated applications.

The release also carries forward the Music Studio, Video Studio, encrypted Music Vault, VST3, automation, and Linux storage improvements introduced in the 0.5.x series. See the [complete 0.6.0 release notes](RELEASE_NOTES_0.6.0.md).

## The creative studios

### Drawing

Create artwork with a canvas, brushes, layers, and color tools. Drawing assets can also be used by the animation and other studio workflows.

### 2D Animation

Build animation with cels, exposures, key poses, storyboard shots, in-between generation, onion skinning, and production-oriented timeline tools. Character artwork, smears, color regions, rigs, and skinning tools support more involved animation work.

### Music

Compose and arrange music with audio clips, a mixer, automation, stem exports, and VST3 plugin workflows. The Music Vault provides encrypted storage for supported project data and backups.

### Video

Organize media, edit on a multitrack timeline, preview projects, and work with proxy media and relinking tools. FFmpeg and ffprobe are used by supported media workflows.

## Modular workspace

KatZ Studio supports optional studio modules. Use the module manager to enable or disable studios and manage installed modules. The uninstall workflow verifies a backup before removal; supported reinstall flows can restore backed-up module data.

## Desktop downloads

KatZ Studio 0.6.0 is now available for Windows, macOS (Intel and Apple Silicon), and Linux. Choose your platform in the downloads section below, or visit [GitHub Releases](https://github.com/KatCodes420/katz-studio/releases/tag/v0.6.0).

| Platform | Package |
| --- | --- |
| Windows x64 | `KatZ.Studio.Setup.0.6.0.exe` |
| Windows x64 portable | `KatZ.Studio.0.6.0.exe` |
| Linux x64 | `KatZ.Studio-0.6.0.AppImage` |
| macOS Intel x64 | `KatZ.Studio-0.6.0-x64.dmg` |
| macOS Apple Silicon ARM64 | `KatZ.Studio-0.6.0-arm64.dmg` |

[Check GitHub Releases](https://github.com/KatCodes420/katz-studio/releases) for the published assets.

**First-launch note:** Desktop packages are not code-signed or notarized. Windows may show a SmartScreen warning; macOS may require approval in Privacy & Security. On Linux, make the AppImage executable before launching it.

## Requirements

- A supported desktop environment for the target operating system.
- Node.js and npm for development from source.
- FFmpeg and ffprobe for supported media import, processing, and export workflows.
- Compatible VST3 plugins for optional plugin workflows in Music Studio.
- An NVIDIA GPU and compatible NVENC support only when using the optional hardware-accelerated encoding path.

## Run from source

```bash
npm install
npm run dev:studio
```

The Vite development server is normally available at `http://localhost:5173`.

To build the application:

```bash
npm run build
```

## Development checks

The repository includes focused checks for the animation systems, studio modules, drawing, music, video, and desktop packaging. The main checks used while preparing 0.6.0 include:

```bash
npm run lint
npm run build
npm run test:animation-e2e
```

Desktop packaging also has a dedicated artifact validation script used by the release workflow.

## Local data and backups

Projects, local media, and exports are stored outside the source repository. On Linux, KatZ Studio uses the XDG configuration, data, state, and cache directories. The 0.5.5 storage migration was designed to copy existing profile and Video Studio data into the new locations without deleting the legacy source directories.

Keep separate backups of important projects and media. Module backup and restore features do not replace a regular backup strategy.

## License

KatZ Studio is distributed under the MIT license. See [LICENSE](LICENSE) and the project notices for details.
