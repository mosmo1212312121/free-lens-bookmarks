# Runtime Validation Report

> Historical results for v0.1.0–v0.1.3. Reproduce these results using the corresponding version of the source and archive. The current build and release instructions are in [README.md](../README.md).

Generated: 2026-10-30

Target: freelens-bookmarks-local 0.1.0 on macOS, Freelens 2.0.0, Node.js 26.7.0.

## Patch 0.1.3

Resource menu registrations now respect the SDK's `toolbar` flag: resource details render an interactive native bookmark icon with a tooltip, while context menus retain the Bookmark label. This removes toolbar text that overlapped adjacent actions.

Validation: ten tests pass, zero fail, zero skip, exit code 0. The production-bundle regression checks both rendering branches, including the absence of text children in toolbar mode. The native test installs the actual 0.1.3 archive and passes URL CRUD and restart persistence; its SHA-256 checksum validates. Evidence suffix: `freelens-bookmarks-test-hSq4Ay`.

The resource toolbar itself has not been visually exercised against a live Kubernetes resource; no test cluster was connected.

## Patch 0.1.2

Replaced the top-bar material icon with the public Freelens Button component labelled Bookmarks. Foreground, background, hover and focus styling now come from the host rather than the top bar's inherited icon colour.

Validation: ten tests pass, zero fail, zero skip, exit code 0, with the native test installing the actual 0.1.2 archive. Its checksum validates. The native test checks the Button class, opacity 1, nontransparent text/background, click navigation and restart persistence. Desktop and narrow-window screenshots were inspected; the host outer window retains its desktop constraints.

Archive evidence suffix: `freelens-bookmarks-test-HJpskz`, including `topbar.png`, `desktop.png` and `mobile.png`. Visual inspection used the host's default dark theme; other themes inherit the native Button styling but were not independently exercised.

## Patch 0.1.1

Fixed the reported "An object could not be cloned" failure at the renderer IPC boundary. Bookmarks received into the UI are deep MobX observables; opening a resource/list or saving a shallow copy with its observable target previously sent a Proxy to Electron. The client now builds plain bookmark/target snapshots for IPC.

The regression was first reproduced as a DataCloneError against the original bundle. The IPC mock now structured-clones requests and responses instead of passing references, and a new test opens and edits actual observable resource/list bookmarks. The existing URL test also uses an observable bookmark.

| Check | Status | Exit Code | Evidence |
| --- | --- | --- | --- |
| Combined regression | PASS | 0 | Ten pass, zero fail, zero skip with FREELENS_EXECUTABLE configured. |
| Version 0.1.1 archive install | PASS | 0 | Native URL CRUD/filtering/restart flow passes with the installed tarball. |
| Package SHA-256 | PASS | 0 | Companion checksum validates; five packaged files. |

Directory evidence suffix: `freelens-bookmarks-test-N5giQH`. Archive evidence suffix: `freelens-bookmarks-test-PIuYzc`.

Run the reproduction commands below using `freelens-bookmarks-local-0.1.1.tgz` for the patched archive. Resource/list clone behavior is verified by bundle tests with actual MobX objects and structured clone; native navigation against a live Kubernetes cluster remains unverified. The storage schema and extension name are unchanged.

## Original 0.1.0 Results

| Check | Status | Exit Code | Evidence |
| --- | --- | --- | --- |
| TypeScript and production ESM build | PASS | 0 | Main and renderer webpack builds complete; host loads both entries. |
| Model and bundle tests | PASS | 0 | Eight pass, zero fail; native test is skipped when no executable is configured. |
| Directory-install native E2E | PASS | 0 | One flow passes using an isolated temporary profile and the real app. |
| Verified tarball native E2E | PASS | 0 | The same flow passes with the installed archive, not the source directory. |
| Final combined regression | PASS | 0 | Nine pass, zero fail, zero skip with FREELENS_EXECUTABLE configured. |
| Package and checksum | PASS | 0 | Five files, approximately 9.4 kB; SHA-256 companion validates. |
| Live Kubernetes navigation | UNVERIFIED | N/A | No disposable cluster supplied or connected. |

Local desktop acceptance passes. Live-cluster resource/list navigation and authentication still need manual sign-off; mocked cross-cluster checks are not a substitute for this.

## Reproduce

From the repository root:

```sh
npm --prefix freelens test
FREELENS_EXECUTABLE=/Applications/Freelens.app/Contents/MacOS/Freelens \
  npm --prefix freelens run test:desktop
FREELENS_EXECUTABLE=/Applications/Freelens.app/Contents/MacOS/Freelens \
  FREELENS_EXTENSION_PACKAGE="$PWD/freelens/freelens-bookmarks-local-0.1.0.tgz" \
  npm --prefix freelens run test:desktop
```

Playwright uses the installed Electron application; no browser download, web server, Docker or database is required. The test closes only the app processes it launches. It leaves temporary profiles/screenshots for inspection and does not install into the user's normal Freelens profile.

## Coverage

- Model tests validate HTTP(S) protocols, embedded credentials, corrupted/unsupported storage schemas, duplicate IDs and resource-path consistency.
- Bundle tests import the actual ESM output with a mocked host, check Deployment registrations, main IPC validation, MobX persistence reactions, rename/pin/remove, single-consumer cross-cluster requests and host-mediated URL opening.
- Native tests use the application menu to install, confirm directory trust where applicable, open Bookmarks, reject a JavaScript URL, add an HTTP(S) URL, pin, rename, search case-insensitively, filter pinned entries, restart, verify persisted name/pin, confirm removal and assert no uncaught renderer errors.
- Screenshots were inspected at 1440x900 and 390x844. Extension controls/text fit; the extension's page has no horizontal content overflow at the narrow viewport. Freelens' own outer window chrome retains desktop layout constraints.
- No Kubernetes resource was created, modified or deleted. URLs were saved but not launched from the native test, to avoid opening the user's external browser; host-mediated URL opening is covered by the bundle test.

Three runnable test files are in the test directory. Authentication failures are not applicable to the local bookmark UI; Kubernetes authentication/authorization remains the host's responsibility and was not exercised here.

## Native Evidence

Final directory run: temporary profile suffix `freelens-bookmarks-test-r3jTNg`.

Final archive run: temporary profile suffix `freelens-bookmarks-test-txKkZf`.

Both reside under the OS temporary directory printed by the test and contain `desktop.png` and `mobile.png`. The archive contains only `dist/main.js`, `dist/renderer.js`, `package.json`, `README.md` and `LICENSE.txt`.

## Fixed During Validation

1. CommonJS renderer output violated the Freelens 2 loading contract; both entries now ship as ESM.
2. IPC construction requires a named subclass and the singleton factory. Direct construction and anonymous classes failed in the real host; bundle mocks now enforce the relevant guard.
3. A raw global-page section was hidden beneath the host's cluster-view layer. The page now uses the public SettingLayout component.
4. Returning an observable array directly from store serialization missed nested mutations in host persistence reactions. Plain, deeply tracked MobX snapshots now persist add, edit and pin changes, verified across a real restart.

The host emits an unrelated macOS login-item permission warning in the isolated test environment; extension activation and the tested flows succeed.

## Verdict

```text
environment:
  docker: NOT_REQUIRED
  node: AVAILABLE - v26.7.0
  playwright: AVAILABLE - installed; Electron launch succeeds
  infra-tier: PRIMARY - host-managed local store and IPC
  browser-tier: PRIMARY - Playwright Electron against Freelens 2.0.0
startup: PASS - isolated host renderer ready; native tests complete in about 5.5 seconds
integration: PASS - exit_code: 0; passed: 8, failed: 0; mocked host, real ESM bundles
e2e: PASS - exit_code: 0; passed: 1, failed: 0 per install mode; directory and archive
overall: NEEDS_SIGNOFF - local workflows pass; live-cluster navigation/authentication unverified
```
