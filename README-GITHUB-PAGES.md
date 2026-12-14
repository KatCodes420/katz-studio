# KatZ Studio website

The public project website is a small, static site kept separately from the Vite/Electron application.

- Website source: `site/index.html`
- Styles: `site/assets/styles.css`
- Small navigation script: `site/assets/site.js`
- Not-found page: `site/404.html`

## Publishing

The GitHub Pages workflow is `.github/workflows/pages.yml`. It deploys the contents of `site/` when changes to that directory or the workflow itself are pushed to `main`. It can also be started manually with the Actions workflow-dispatch control.

The expected project URL is:

https://katcodes420.github.io/katz-studio/

The static site does not contain the desktop installers. It links to the GitHub Releases page, where the release workflow attaches the platform packages.

## Updating release information

The site and README are maintained alongside the application release. Before announcing a new version, check the version text and release status in:

- `site/index.html`
- `README.md`
- The corresponding `RELEASE_NOTES_<version>.md` file

The desktop workflow uses the matching release-notes file as the GitHub release description. A tag push creates a **draft** release; publish that draft after checking the generated assets.

## Local preview

The site is plain HTML, CSS, and JavaScript. It can be opened directly in a browser or served from the repository root with a local static-file server. No frontend build step is required for the website itself.
