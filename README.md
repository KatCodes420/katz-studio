# KatZ Studio

**DRAW • ANIMATE • EDIT • COMPOSE**

A local-first creative workspace for music composition, vector drawing, 2D animation, and multitrack video and audio editing.

**Application version: 0.5.5 — AVAILABLE NOW** · [Download KatZ Studio 0.5.5](https://github.com/KatCodes420/katz-studio/releases/tag/v0.5.5) · [Release notes](RELEASE_NOTES_0.5.5.md)

## What's New in 0.5.5

- **Music Studio audio clips:** Add audio clips to arrangements with non-destructive movement, trimming, splitting, gain and fades.
- **Dedicated mixer channel:** Route Audio Clips through their own channel with volume, pan, mute, solo, effects sends and independent metering.
- **Automation and exports:** Automate Audio Clips volume and pan; export full songs, selected bars, instrument stems and Audio Clips stems.
- **VST3 workflows:** Discover installed plugins, automate live parameters and use offline plugin rendering.
- **Encrypted Music Vault:** Protect project autosaves, portable backups and authenticated audio-asset chunks using ML-KEM-1024, HKDF-SHA-512 and AES-256-GCM.
- **Video Studio:** Improve shared asset handling, proxies, preview, media relinking, scopes and persistent workspace preferences.
- **Linux storage:** Use XDG directories and copy existing application and Video Studio data without deleting the original directories.
- **Localization:** Update the catalogue to 236 unique phrases across 29 languages.

## Other creative tools

- **2D Animation Studio:** Vector, text, and image layers; keyframed transforms and opacity; easing; Bezier motion paths; onion skin; GIF, animated WebP, APNG, H.264 MP4, PNG sequence ZIP, and Lottie exports.
- **Drawing and brushes:** Pressure-, tilt-, and speed-aware dynamics for supported pens; stabilization; taper; calligraphy; symmetry; custom brush presets with import/export.
- **Layers and gradients:** Layer groups; per-layer opacity and blend modes; linear and radial gradients; draggable on-canvas gradient handles, including rotated objects.
- **Video and audio:** Multitrack timeline; split, trim, ripple edit; snapping; track locking; paired A/V edge snapping; FFmpeg export.

## Desktop downloads — 0.5.5

All five official KatZ Studio 0.5.5 desktop builds are available now:

| Platform | Download |
| --- | --- |
| Windows x64 | [Installer (NSIS)](https://github.com/KatCodes420/katz-studio/releases/download/v0.5.5/KatZ.Studio.Setup.0.5.5.exe) · [Portable EXE](https://github.com/KatCodes420/katz-studio/releases/download/v0.5.5/KatZ.Studio.0.5.5.exe) |
| Linux x64 | [AppImage](https://github.com/KatCodes420/katz-studio/releases/download/v0.5.5/KatZ.Studio-0.5.5.AppImage) |
| macOS Intel x64 | [DMG](https://github.com/KatCodes420/katz-studio/releases/download/v0.5.5/KatZ.Studio-0.5.5-x64.dmg) |
| macOS Apple Silicon ARM64 | [DMG](https://github.com/KatCodes420/katz-studio/releases/download/v0.5.5/KatZ.Studio-0.5.5-arm64.dmg) |

[View KatZ Studio 0.5.5 on GitHub](https://github.com/KatCodes420/katz-studio/releases/tag/v0.5.5) for release notes and asset details.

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

Projects, local media and exports are stored outside the repository. On Linux, KatZ Studio uses the XDG configuration, data, state and cache directories. The 0.5.5 migration copies the existing Electron profile and Video Studio data into their new locations without deleting the legacy source directories. Keep separate backups of important projects and media.

## License

MIT. See [LICENSE](LICENSE).
