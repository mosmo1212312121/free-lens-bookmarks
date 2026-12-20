import { Main } from "@freelensapp/extensions";
import { reaction } from "mobx";
import { isBookmark, type Bookmark } from "./model";
import { BookmarksStore } from "./store";

class BookmarksMainIpc extends Main.Ipc {}

export default class BookmarksMainExtension extends Main.LensExtension {
  private readonly store = new BookmarksStore();
  private readonly ipc = BookmarksMainIpc.createInstance(this);
  private pending?: { bookmark: Bookmark; expires: number; ready: boolean };
  private dispose?: () => void;

  onActivate() {
    this.store.loadExtension(this);
    this.ipc.handle("snapshot", () => this.store.toJSON());
    for (const operation of ["create", "update"] as const) {
      this.ipc.handle(operation, (_event, bookmark: unknown) => {
        if (!isBookmark(bookmark)) throw new Error("Invalid bookmark.");
        this.store[operation](bookmark);
        return this.store.toJSON();
      });
    }
    this.ipc.handle("remove", (_event, id: unknown) => {
      if (typeof id !== "string") throw new Error("Invalid bookmark ID.");
      this.store.remove(id);
      return this.store.toJSON();
    });
    this.ipc.handle("move", (_event, id: unknown, targetId: unknown) => {
      if (typeof id !== "string" || typeof targetId !== "string") throw new Error("Invalid bookmark IDs.");
      this.store.move(id, targetId);
      return this.store.toJSON();
    });
    this.ipc.handle("pin", (_event, id: unknown) => {
      if (typeof id !== "string") throw new Error("Invalid bookmark ID.");
      this.store.togglePin(id);
      return this.store.toJSON();
    });
    this.ipc.handle("open", async (_event, bookmark: unknown) => {
      if (!isBookmark(bookmark) || bookmark.target.type === "url") throw new Error("Invalid resource bookmark.");
      const { clusterId } = bookmark.target;
      if (!Main.Catalog.getClusterById(clusterId)) throw new Error("The bookmarked cluster is no longer available.");
      const request = { bookmark, expires: Date.now() + 60_000, ready: false };
      this.pending = request;
      try {
        await Main.Navigation.navigate(`/cluster/${encodeURIComponent(clusterId)}`);
        if (this.pending !== request) return;
        request.ready = true;
        this.ipc.broadcast("open-pending");
      } catch (error) {
        if (this.pending === request) this.pending = undefined;
        throw error;
      }
    });
    this.ipc.handle("take-pending", (_event, clusterId: unknown) => {
      if (!this.pending || this.pending.expires < Date.now()) {
        this.pending = undefined;
        return;
      }
      if (!this.pending.ready) return;
      const target = this.pending.bookmark.target;
      if (target.type === "url" || target.clusterId !== clusterId) return;
      const bookmark = this.pending.bookmark;
      this.pending = undefined;
      return bookmark;
    });
    this.dispose = reaction(() => JSON.stringify(this.store.toJSON()), () => this.ipc.broadcast("changed", this.store.toJSON()));
  }

  onDeactivate() {
    this.dispose?.();
    this.pending = undefined;
  }
}