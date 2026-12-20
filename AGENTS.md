# Repository Guidelines

## Project Structure & Module Organization

This repository contains the FreeLens 2.x extension. `src/main.ts` handles IPC and persistence. `src/renderer.tsx` registers pages, menus and navigation. Other modules in `src/` handle the model, validation, resource catalog, store, client and React UI. Store tests in `test/`, artwork in `assets/` and historical validation reports in `docs/`. The GitHub release workflow is in `.github/workflows/freelens-release.yml`.

## Build, Test, and Development Commands

Run all commands from the repository root with Node.js 22+.

- `npm ci --ignore-scripts --legacy-peer-deps` installs locked dependencies.
- `npm run build` checks TypeScript and generates the main and renderer bundles in `dist/`.
- `npm test` builds and runs the Node.js regression suite.
- `npm audit --include=dev` checks known dependency vulnerabilities.
- `npm pack` creates the installable extension archive.

For local development, build and load the absolute repository path in FreeLens Extensions using an isolated test profile.

## Coding Style & Naming Conventions

Use TypeScript, double quotes, and semicolons. Match indentation of surrounding code. Prefer PascalCase for components, camelCase for functions, and kebab-case filenames. Use the host-provided React, MobX and FreeLens APIs. No separate lint or formatter is configured.

## Testing Guidelines

Use `node:test` and strict assertions in `test/*.test.cjs`. Cover persistence, pin status, saved order, input validation and package contents. No coverage threshold is configured. Run the desktop test using the installed FreeLens executable.

```sh
FREELENS_EXECUTABLE=/Applications/Freelens.app/Contents/MacOS/Freelens \
  npm run test:desktop
```

The desktop test skips without this variable. Run `node --test test/demo.cjs` with the same variable to test Pod Search on a mock cluster after building.

## Security and Releases

Preserve the extension name and storage schema across upgrades. Keep secrets out of fixtures and plaintext bookmarks. Use descriptive commit subjects. Summarize behavior changes and test results in pull requests, with screenshots for UI changes. Update `CHANGELOG.md` for releases. GitHub Actions takes the package version from the release tag and publishes checked archives with SHA-256 checksums.
