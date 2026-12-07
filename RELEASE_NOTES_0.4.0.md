# KatZ Studio 0.4.0

KatZ Studio 0.4.0 expands the desktop creative suite with a substantially
upgraded Music Studio and native desktop packaging.

## Music Studio

- Eight-bar arrangement with independent drum and melody clips.
- 16-step drum sequencer with tempo, swing and metronome controls.
- Piano Roll with note editing, quantization, velocity and MIDI pitch support.
- MIDI import and export.
- Synth controls including ADSR envelopes, oscillator layering and presets.
- Mixer with volume, pan and effect sends.
- Delay, reverb, EQ and compressor controls.
- Automation lanes for musical parameters.
- WAV sample loading, trimming, volume and slicing.
- VST3 plugin integration through the native host.

## Playback workflow

- Sticky transport bar remains accessible while scrolling.
- Spacebar toggles Play and Stop.
- Keyboard shortcut avoids editable fields and other controls.

## Desktop packages

Automated release builds are configured for:
- Linux x64 AppImage.
- Windows x64 installer and portable executable.
- macOS Intel x64 DMG.
- macOS Apple Silicon ARM64 DMG.

## Important installation notes

These desktop builds are not code-signed or notarized.
Windows may display a SmartScreen warning. macOS may require approval
in Privacy & Security.

On Linux, the AppImage normally requires FUSE 2. On WSL environments
without FUSE, use the `--appimage-extract-and-run` option.

Bundled third-party notices and licence files are included in each
desktop package under `resources/licenses/`.
