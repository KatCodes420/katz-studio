# KatZ Studio website

This bundle adds a static product website under `site/` and a separate GitHub Actions workflow at `.github/workflows/pages.yml`.

## What is included

- Responsive KatZ Studio landing page and custom timeline illustration
- Feature overview based on the current video timeline tools
- Downloads for all five files in the public `v0.1.0` GitHub release
- First-launch notes for unsigned desktop builds
- Custom 404 page and SVG favicon
- GitHub Pages workflow that deploys `site/` on pushes to `main`

The website is static HTML, CSS and JavaScript. It does not change the Electron application or its desktop-release workflow.

## Install into the repository

From the repository root, copy the contents of this bundle so that `site/` and `.github/` merge into the existing repository. Do not replace `.github/workflows/desktop-release.yml`.

Then:

```bash
git status --short
git diff --check
git add site .github/workflows/pages.yml README-GITHUB-PAGES.md
git commit -m "Add KatZ Studio website"
git push origin main
```

## Enable GitHub Pages once

In the GitHub repository:

1. Open **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Save if GitHub presents a Save button.

The `Deploy KatZ Studio website` workflow then publishes the site after the push to `main`. You can monitor it from the repository's **Actions** tab.

Expected URL:

`https://katcodes420.github.io/katz-studio/`

## Update release downloads

The five download links currently point to the exact assets from the public `v0.1.0` release. When a new release is published, update the filenames and version in `site/index.html`.
