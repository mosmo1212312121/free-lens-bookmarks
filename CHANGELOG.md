# FreeLens Bookmarks changelog

Changes to `freelens-bookmarks-local`, newest first.

## Unreleased

- Consolidated the repository into a single FreeLens extension with source code under `src/` and tests under `test/`.
- Updated build, packaging and GitHub release paths to use the repository root.

## 1.0.1

- Renamed the GitHub Actions workflow to **FreeLens Extension Release** and updated the documentation and installation URL.

## 0.1.10

- Block new or replacement URLs with recognized token, password, API key or signature parameters in both the editor and the main process.
- Hide flagged URL details in the list, search and editor. Existing links still open and can be renamed without changing the saved URL, pin or position.
- Include only `dist/main.js` and `dist/renderer.js` from the build directory in the npm package.

## 0.1.9

- Removed the **Bookmark resource** icon from resource details toolbars. Use **Add Pod Search Bookmark** on Pod rows and **Bookmark...** on other supported resource rows.

## 0.1.8

- Updated three transitive development dependencies to address npm security advisories.
  - `cross-spawn` 7.0.6 → 7.1.2 for Windows process and argument handling.
  - `semver` 7.8.5 → 7.8.6 for version range parsing.
  - `terser` 5.51.2 → 5.51.4 for source map handling.
- Kept direct dependency versions, bookmark storage and ordering unchanged.

## 0.1.7

- Separated creation from editing. An older editor can no longer restore a deleted bookmark, revert pin changes or move an item.
- Discarded failed cluster navigation requests without clearing a newer request. A request can only open after navigation succeeds.
- Validated resource links against built-in resource kinds, API groups, version syntax, scope, plural and name. RBAC names such as `system:discovery` work with raw and encoded colons.
- Added a warning for common credential parameters in URL queries and fragments. Existing links remain unchanged. Storage is still plain text.
- Kept the existing storage schema, pin groups and saved order.

## 0.1.6

- Removed **Bookmark...** from the Pod row menu. Right-click a Pod and choose **Add Pod Search Bookmark** to save a search.
- Existing bookmarks still open as before. The Pod details icon, other resource menus and the top-bar **Bookmarks** button remain available.

## 0.1.5

- Added drag-and-drop ordering. Focus a row’s handle and press ↑ or ↓ to move it with the keyboard.
- Saved the order automatically across restarts. Pinned items stay above regular items. Each group has its own order.
- Preserved alphabetical order on the first upgrade. New items go to the end of their group. Clear text search before reordering.

## 0.1.4

- Added **Add Pod Search** on the Bookmarks page and **Add Pod Search Bookmark** in the Pod row menu.
- Prefilled the cluster, namespace and a suggested service name from the selected Pod. All fields can be edited before saving.
- Opened saved searches in the native Pods view with the selected namespace and a search for `<service-name>-`. FreeLens uses substring matching, so similar names may also appear.
- Restored the saved query when the Pods view loaded a previous search.

### 0.1.4-poc.1 (preview)

- Introduced manual Pod searches from the Bookmarks page and tested opening them from the top bar and cluster sidebar.

## 0.1.3

- Changed the resource details action to a native bookmark icon with a tooltip to prevent overlapping toolbar text.

## 0.1.2

- Switched the top-bar **Bookmarks** action to a native themed button to keep its label readable.

## 0.1.1

- Fixed “An object could not be cloned” when opening or editing bookmarks for resources and lists.

## 0.1.0

- Released the FreeLens 2 port with bookmarks for Kubernetes resources, resource lists and HTTP(S) URLs.
- Added a top-bar entry, cluster sidebar page and command palette actions.
- Added search, pinning, editing, removal and local storage. Resource and list bookmarks can switch to their saved cluster.
