# KatZ Studio

**DRAW • ANIMATE • EDIT • COMPOSE**

A local-first creative workspace for music composition, vector drawing, 2D animation, and multitrack video and audio editing.

**Application version: 0.5.0** · [Downloads](https://github.com/KatCodes420/katz-studio/releases)

## What's New in 0.5.0

- **Asset workflow:** New Asset Browser and Command Center, with shared asset handoff between creative workspaces.
- **Drawing and animation:** Improved selection, clipboard, history, image placement, layer appearance controls, and animation workflows.
- **Music Studio security:** Native desktop vault with ML-KEM-1024 key encapsulation, HKDF-SHA-512, AES-256-GCM encryption, and scrypt-based passphrase protection.
- **Encrypted recovery:** Encrypted autosaves, recovery snapshots, project exports, and portable vault backup and restore in the desktop app.
- **Video Studio:** Multi-clip editing, transitions, nested sequences, color scopes, and render-queue improvements.
- **Persistent video workspace:** Preview zoom and timeline height preferences survive application restarts.
- **Mobile appearance:** Blossom, a light white-and-pink theme, plus improved phone-width workspace layout and touch targets.
- **Desktop distribution:** Linux x64 AppImage, Windows x64 installer and portable EXE, macOS Intel x64 DMG, and Apple Silicon ARM64 DMG.

## Other creative tools

- **2D Animation Studio:** Vector, text, and image layers; keyframed transforms and opacity; easing; Bezier motion paths; onion skin; GIF, animated WebP, APNG, H.264 MP4, PNG sequence ZIP, and Lottie exports.
- **Drawing and brushes:** Pressure-, tilt-, and speed-aware dynamics for supported pens; stabilization; taper; calligraphy; symmetry; custom brush presets with import/export.
- **Layers and gradients:** Layer groups; per-layer opacity and blend modes; linear and radial gradients; draggable on-canvas gradient handles, including rotated objects.
- **Video and audio:** Multitrack timeline; split, trim, ripple edit; snapping; track locking; paired A/V edge snapping; FFmpeg export.

## Desktop downloads

Choose an asset from the [GitHub Releases page](https://github.com/KatCodes420/katz-studio/releases).

| Platform | Assets |
| --- | --- |
| Windows x64 | Installer and portable executable |
| Linux x64 | AppImage |
| macOS Intel | x64 DMG |
| macOS Apple Silicon | ARM64 DMG |

Builds are not code-signed or notarized. Windows may show a SmartScreen warning; macOS may require approval in Privacy & Security. Review `THIRD_PARTY_NOTICES.md` and bundled licence files.

## Requirements

- Node.js and npm for development
- FFmpeg and ffprobe for media probing and video export
- Compatible NVIDIA hardware for optional NVENC encoding

## Getting started

```bash
git clone https://github.com/KatCodes420/katz-studio.git
cd katz-studio
npm install
npm run dev:studio
```

Open http://localhost:5173.

## Development

`npm run build` · `npm run test:animation` · `npm run test:drawing` · `npm run test:gradient` · `npm run test:gradient-handles` · `npm run test:appearance` · `npm run test:layers` · `npm run test:brush-presets` · `npm run lint`

## Local data

Projects, local media, and exports are stored outside the repository at `~/.katz-studio/video-studio/`. Back up this directory separately. Never commit credentials or private media.

## License

MIT. See [LICENSE](LICENSE).
