# KatZ Studio

**DRAW • ANIMATE • EDIT • COMPOSE**

KatZ Studio is a local-first creative workspace combining vector drawing, animation and video editing tools.

## Features

- Vector drawing and colour editing
- Canvas and layer workflows
- Animation and keyframes
- Multitrack video and audio timeline
- Clip splitting, trimming and ripple editing
- Timeline snapping, track locking and undo/redo
- Local media and project management
- FFmpeg-based video export
- Hardware encoding when supported

## Requirements

- Node.js and npm
- FFmpeg and ffprobe for media probing and video export
- Compatible NVIDIA hardware for optional NVENC encoding

## Getting started

Clone the repository: `git clone https://github.com/KatCodes420/katz-studio.git`

Enter the project: `cd katz-studio`

Install dependencies: `npm install`

Start the studio: `npm run dev:studio`

Open http://localhost:5173.

Press Ctrl+C to stop both local services.

## Development commands

| Command | Purpose |
| --- | --- |
| `npm run dev:studio` | Start the editor and video service |
| `npm run build` | Type-check and build |
| `npm run test:timeline` | Run timeline regression tests |
| `npm run lint` | Run ESLint |

## Local data and privacy

Application data is stored outside the repository at `~/.katz-studio/video-studio/`.

This contains local media, projects and exports. It is not included in normal source commits.

Back up this directory separately to preserve personal projects and media. Never commit credentials, private media or environment files.

Both development services bind to the local machine.

## License

MIT License. See [LICENSE](LICENSE).
