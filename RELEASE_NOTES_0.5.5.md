# KatZ Studio 0.5.5

**AVAILABLE NOW** — [Download KatZ Studio 0.5.5](https://github.com/KatCodes420/katz-studio/releases/tag/v0.5.5).

KatZ Studio 0.5.5 brings substantial Music Studio improvements, Video Studio refinements, Linux storage migration, and desktop packaging fixes.

## Music Studio

- Added audio clips to the arrangement, with persistent audio assets stored in IndexedDB.
- Added non-destructive clip movement, trimming, splitting, gain, and fade editing.
- Added a dedicated Audio Clips mixer channel with volume, pan, mute, solo, effects sends, and independent level metering.
- Added Audio Clips volume and pan automation.
- Extended offline rendering and export to support full-song, selected-bar, individual instrument, and Audio Clips stems.
- Included Audio Clips in the all-stems ZIP export.
- Improved Piano Roll note-group editing, clipboard workflows, and shortcuts.
- Expanded VST3 support with plugin scanning, live parameter automation, and offline rendering.

## Encrypted Music Vault

- Added encrypted project autosave and portable encrypted vault backups.
- Added authenticated encrypted audio-asset chunk storage.
- Added vault lock, unlock, restart recovery, backup restoration, and import/export coverage.
- Uses ML-KEM-1024, HKDF-SHA-512, and AES-256-GCM for the vault encryption flow.

## Video Studio

- Improved the shared Asset Browser for image, audio, and video media.
- Improved non-destructive video proxy generation, preview, and media relinking.
- Added independently controlled video scopes and persistent workspace preferences.
- Preserved existing project autosaves and media during the Linux storage migration.

## Linux storage and desktop packaging

- Adopted XDG base directories for KatZ Studio configuration, persistent data, state, and cache.
- Migrates the existing Electron profile and Video Studio data copy-only; legacy source directories are not deleted or overwritten.
- Separates durable Electron session storage from Chromium's regenerable HTTP disk cache.
- Includes all runtime server modules in the packaged application, fixing missing server-module imports in AppImage releases.

## Localization

- Updated the localization catalogue with 236 unique phrases across 29 languages.

## Downloads

This release provides five desktop downloads:

| Platform | File |
|---|---|
| Linux x64 | KatZ.Studio-0.5.5.AppImage |
| Windows x64 installer (NSIS) | KatZ.Studio.Setup.0.5.5.exe |
| Windows x64 portable | KatZ.Studio.0.5.5.exe |
| macOS Intel x64 | KatZ.Studio-0.5.5-x64.dmg |
| macOS Apple Silicon ARM64 | KatZ.Studio-0.5.5-arm64.dmg |

### Linux note

On Linux systems without FUSE 2, the AppImage can be launched with the --appimage-extract-and-run option.

### Existing user data

On Linux, the first launch migrates existing KatZ Studio profile and Video Studio data into their XDG locations without deleting the original data. Keep a separate backup before manually removing any legacy directories.
