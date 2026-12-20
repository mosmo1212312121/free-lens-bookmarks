import { Common, Renderer } from "@freelensapp/extensions";
import { action, makeObservable, observable, observableRef } from "mobx";
import { type Bookmark, decodeBookmarks, isBookmark, isWebUrl } from "./model";

const snapshotBookmark = (bookmark: Bookmark): Bookmark => ({
  id: bookmark.id,
  name: bookmark.name,
  pinned: bookmark.pinned,
  target: { ...bookmark.target },
});

export class BookmarksClient {
  bookmarks: Bookmark[] = [];
  draft?: Bookmark;
  draftMode: "create" | "update" = "create";
  loading = true;
  error?: string;

  constructor(readonly ipc: Renderer.Ipc) {
    makeObservable(this, { bookmarks: observable, draft: observableRef, draftMode: observable, loading: observable, error: observable, receive: action, edit: action, close: action });
  }

  receive(data: unknown) {
    this.bookmarks = decodeBookmarks(data);
    this.loading = false;
    this.error = undefined;
  }

  async refresh() {
    try { this.receive(await this.ipc.invoke("snapshot")); }
    catch (error) {
      action(() => { this.loading = false; this.error = error instanceof Error ? error.message : String(error); })();
    }
  }

  edit(bookmark: Bookmark, mode: "create" | "update" = "create") {
    this.draftMode = mode;
    this.draft = bookmark;
  }
  close() { this.draft = undefined; }

  async mutate(operation: "create" | "update" | "remove" | "pin", value: Bookmark | string) {
    this.receive(await this.ipc.invoke(operation, typeof value === "string" ? value : snapshotBookmark(value)));
  }

  async move(id: string, targetId: string) {
    this.receive(await this.ipc.invoke("move", id, targetId));
  }

  async open(bookmark: Bookmark) {
    if (!isBookmark(bookmark)) throw new Error("Invalid bookmark.");
    if (bookmark.target.type !== "url") return this.ipc.invoke("open", snapshotBookmark(bookmark));
    if (!isWebUrl(bookmark.target.url)) throw new Error("Only HTTP(S) links are allowed.");
    await new Common.Catalog.WebLink({
      metadata: { uid: bookmark.id, name: bookmark.name, labels: {} },
      status: { phase: "available" },
      spec: { url: bookmark.target.url },
    }).onRun();
  }
}

export const reportError = (error: unknown) => Renderer.Component.Notifications.error(error instanceof Error ? error.message : String(error));