<p align="center"><img src="assets/icon.svg" width="64" alt="Bookmarks icon" /></p>

# FreeLens Bookmarks

**FreeLens 2.x · Tested on FreeLens 2.0.0**

[ภาษาไทย](README.th.md)

Get back to the Pods, resources, lists, and web links you use every day. Saved Pod searches remember the cluster, namespace, and service name, so the same bookmark works when Pod names change after a rollout.

## Features

- **Pod Search** saves a service-name search and opens the native Pods view with the selected namespace.
- **Resource and list bookmarks** open the saved Kubernetes resource or resource list in the correct cluster.
- **URL bookmarks** open HTTP(S) links in the default browser.
- **Bookmark management** supports editing, pinning, searching, removing, and drag-and-drop or keyboard ordering.
- **Local storage** preserves bookmarks, pin status, and custom order across application restarts.

## Getting started

### Requirements

- FreeLens 2.x. Version 2.0.0 is the tested host.
- Node.js 22+ and npm when building from source.
- A configured Kubernetes cluster for cluster-specific bookmarks.

### Install from GitHub Releases

1. Open **Releases** in the GitHub repository that distributes this extension. Under **Assets**, right-click `freelens-bookmarks.tgz` and copy its link. The link should end in `.tgz`.
2. Open **FreeLens → Extensions** (`Cmd+Shift+E` on macOS, `Ctrl+Shift+E` on Windows or Linux). Paste the link and click **Install**.
3. If prompted to upgrade, choose **Replace**. Check that `freelens-bookmarks-local` is **Enabled** and open **Bookmarks**.

Use the link below to install the latest release. To upgrade, paste the same link into **Extensions** again.

```text
https://github.com/mosmo1212312121/free-lens-bookmarks/releases/latest/download/freelens-bookmarks.tgz
```

FreeLens fetches the matching `.tgz.sha256` automatically. For a private release or an offline install, download both files into one folder and paste the local path to the `.tgz`. No Node.js installation is needed.

### Build and install from source

Run from the repository root.

```sh
npm ci --ignore-scripts --legacy-peer-deps
npm run build
archive=$(npm pack --ignore-scripts --silent)
shasum -a 256 "$archive" > "$archive.sha256"
shasum -a 256 -c "$archive.sha256"
```

1. Open **FreeLens → Extensions**.
2. Enter the absolute path to the generated `.tgz`, with the checksum file alongside it.
3. Click **Install** and confirm the installation or replacement.
4. Check that the extension is **Enabled**.

A locally generated checksum verifies file integrity. Install packages from sources you trust.

> [!IMPORTANT]
> When upgrading an existing installation, back up its extension store before replacing the package. The extension keeps the same ID and storage schema. Older releases may discard Pod Search records when saving.

## Usage

### Create a Pod Search Bookmark

1. In **Workloads → Pods**, right-click a Pod and choose **Add Pod Search Bookmark**.
2. Review the editable fields. A suggested service name is derived from the owning workload, Pod template hash, or Pod name.
3. Click **Save**, then open the **Bookmarks** page and select the entry.

![Native Pods view after opening a search bookmark](assets/freelens-pod-search-results.png)

You can also choose **Add Pod Search** on the Bookmarks page and enter the fields manually. For example, enter `profile-service` in the service name field and `migration` in the namespace field. FreeLens selects the namespace and searches for `profile-service-`.

> [!NOTE]
> Native search uses substring matching. A name such as `other-profile-service-abc` may also match. Review the suggested service name, active cluster, namespace, and visible results before working with a Pod. Enter the service name without `-*`. Linked Search and restricted-cluster behavior remain unverified.

### Manage bookmarks

Open **Bookmarks** in the top bar or cluster sidebar, or run **Bookmarks: Open** from the Command Palette.

| Action | How to use |
| --- | --- |
| Open | Select the bookmark name or open icon |
| Add URL | Select **Add URL** or run **Bookmarks: Add URL** |
| Add resource list | Select **Add List**, then choose the cluster and list |
| Add resource | Select **Bookmark...** in a supported resource's row menu |
| Edit / remove | Use the item's edit or remove icon |
| Pin / filter | Use the pin icon or select **Pinned** to filter |
| Reorder | Drag the handle or focus it and press ↑ / ↓ within the same pin group |

Pinned entries appear above the regular entries. Clear text search before reordering. The Pinned filter permits reordering within the pinned group.

Resource and list bookmarks switch to their saved cluster and wait for connection. Complete required authentication in FreeLens. A pending open expires after 60 seconds.

## Supported resources and limitations

**Lists:** Pods, Deployments, ConfigMaps, Secrets, Services, Nodes, Namespaces, and Custom Resource Definitions.

Resource bookmarks support 30 registered built-in Kubernetes kinds, including common workloads, storage, network and RBAC resources. Right-click a Pod to save a search. Use the row menu for other supported resource types. Arbitrary custom-resource kinds and other list routes are outside the current support.

## Repository structure

| Path | Purpose |
| --- | --- |
| `src/main.ts` | Main process IPC and persistence |
| `src/renderer.tsx` | FreeLens pages, menus and navigation |
| `src/` | Bookmark models, validation, store and React UI |
| `test/` | Regression and desktop tests |
| `assets/` | Artwork and documentation screenshots |
| `docs/` | Historical validation results |
| `.github/workflows/` | Automated release workflow |

Development commands are run from the repository root. Builds write to `dist/`.

## Development and testing

Run from the repository root.

```sh
npm run build
npm test
npm audit
```

The build checks TypeScript and bundles the main and renderer entry points using webpack. React, MobX, and the FreeLens extension API are provided by the host.

To develop locally, build the extension and install the absolute path to the repository root in an isolated FreeLens profile.

For the desktop UI test on macOS:

```sh
FREELENS_EXECUTABLE=/Applications/Freelens.app/Contents/MacOS/Freelens \
  npm run test:desktop
```

Run the Pod Search integration test with a loopback mock cluster:

```sh
FREELENS_EXECUTABLE=/Applications/Freelens.app/Contents/MacOS/Freelens \
  node --test test/demo.cjs
```

Build before running the integration test. It writes screenshots into the temporary test profile directory printed in the test log. Use a disposable test profile for local development. Both desktop tests create their own temporary profiles. To test a packaged archive, set `FREELENS_EXTENSION_PACKAGE` to its absolute path along with `FREELENS_EXECUTABLE`.

## Publish a GitHub release

The [FreeLens Extension Release workflow](.github/workflows/freelens-release.yml) uses Node.js 24. Push the repository with its source, lockfile and workflow before creating the version tag. Enable Actions and allow the publishing job to write release assets.

- **Check before publishing (recommended).** Push a version tag such as `v0.1.10`. In **Actions → FreeLens Extension Release → Run workflow**, enter that exact tag. Once checks pass, the workflow creates a release or publishes the matching draft. Saving a draft alone does not trigger Actions. Use this path for immutable releases.
- **Publish from GitHub Releases.** Choose **Publish release**. The release page becomes public immediately in a public repository. The workflow attaches the files to that release after checks pass. Wait for the workflow to finish before sharing the link.

The tag sets the package version in the runner's checkout. For example, `v0.1.10` produces `freelens-bookmarks-local-0.1.10.tgz` and the identical `freelens-bookmarks.tgz`, each with its own `.sha256`. To pin a version, copy the versioned asset link. A failed audit, build or regression test prevents upload. Desktop tests require a separate FreeLens installation.

## Data and security

The extension stores bookmark metadata in FreeLens's local extension store. It changes navigation and search filters while Kubernetes access remains subject to the host's authentication and cluster permissions.

> [!WARNING]
> Bookmark names and URLs are saved as plain text. Avoid adding credentials, tokens, or signed URLs. New and replacement URLs with recognized credential parameters are blocked. Detection cannot cover every sensitive value. Existing links still open, but only their origin is shown for flagged URLs. Leave the URL field empty to keep a hidden link when renaming it.

On macOS, back up the bookmark store at `~/Library/Application Support/Freelens/extension-store/freelens-bookmarks-local/bookmarks.json`. The extension ID stays the same across local releases.
