# KatZ Studio

**DRAW • ANIMATE • EDIT • COMPOSE**

A local-first creative workspace for music composition, vector drawing, 2D animation, and multitrack video and audio editing.

**Latest release: 0.4.0** · [Downloads](https://github.com/KatCodes420/katz-studio/releases)

## What's New in 0.4.0

- **Music Studio:** Eight-bar arrangements, independent drum and melody clips, and a 16-step sequencer with tempo, swing and metronome controls.
- **Piano Roll and MIDI:** Note editing, quantization, velocity controls, MIDI import and export.
- **Synthesizer and mixer:** ADSR envelopes, oscillator layering, presets, volume, pan and effect sends.
- **Audio effects and automation:** Delay, reverb, EQ, compressor and automation lanes.
- **Samples and plugins:** WAV loading, trimming, volume, slicing and VST3 plugin integration through the native host.
- **Playback workflow:** Sticky transport toolbar and Spacebar Play/Stop shortcut.
- **Desktop packages:** Linux AppImage, Windows installer and portable executable, macOS Intel DMG and Apple Silicon DMG.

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
