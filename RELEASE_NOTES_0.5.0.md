# KatZ Studio 0.5.0

KatZ Studio 0.5.0 expands the creative workspace with a unified asset workflow,
new video editing capabilities, a native encrypted Music Studio vault, and a
refreshed mobile appearance.

## Asset workflow

- New Asset Browser for browsing and managing creative assets.
- Command Center for navigating and invoking studio actions.
- Shared asset handoff between supported creative workspaces.
- Improved image and drawing asset workflows.

## Drawing and animation

- Expanded selection, clipboard, and history helpers.
- Improved layer appearance controls, including opacity and blend modes.
- Updated drawing and animation workspace integrations.
- Additional image and asset handling improvements.

## Music Studio

- Native desktop vault with ML-KEM-1024 key encapsulation.
- HKDF-SHA-512 key derivation and AES-256-GCM authenticated encryption.
- Scrypt-based passphrase protection for the wrapped private key.
- Encrypted project autosaves and independent encrypted recovery snapshots.
- Encrypted project export and portable encrypted vault backup and restore.
- Vault locks on application restart and requires the passphrase to unlock.
- Continued sequencer, Piano Roll, MIDI, mixer, sample, and VST3 workflows.

The native vault is available in the desktop application. Browser mode continues
to use local unencrypted project storage and displays an availability warning.
The cryptographic implementation has not received an independent external
security audit; users should maintain separate backups of important projects.

## Video Studio

- Expanded multi-clip selection and editing.
- Transition and nested-sequence workflow improvements.
- Color scopes and render-queue improvements.
- Persistent preview zoom and timeline-height workspace preferences.
- Workspace preferences are restored after restarting the application.

## Appearance and mobile workspace

- New Blossom light theme with white surfaces, pale pink panels, and pink accents.
- Blossom becomes the default for fresh installations.
- Existing saved themes other than the previous Midnight default are preserved.
- Improved mobile header layout, horizontally scrollable workspace tabs, and
  larger touch targets.

## Desktop packages

The release contains five native desktop assets:

- Linux x64 AppImage: `KatZ.Studio-0.5.0.AppImage`
- Windows x64 NSIS installer: `KatZ.Studio.Setup.0.5.0.exe`
- Windows x64 portable executable: `KatZ.Studio.0.5.0.exe`
- macOS Intel x64 DMG: `KatZ.Studio-0.5.0-x64.dmg`
- macOS Apple Silicon ARM64 DMG: `KatZ.Studio-0.5.0-arm64.dmg`

## Installation notes

These desktop builds are not code-signed or notarized. Windows may display a
SmartScreen warning. macOS may require approval in Privacy & Security.

On Linux, the AppImage normally requires FUSE 2. In environments without FUSE,
try the `--appimage-extract-and-run` option.

Bundled third-party notices and licence files are included in each desktop
package under `resources/licenses/`.
