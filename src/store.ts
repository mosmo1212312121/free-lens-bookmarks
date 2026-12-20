import { Common } from "@freelensapp/extensions";
import { action, makeObservable, observable, toJS } from "mobx";
import { type Bookmark, decodeBookmarks, isBookmark, sensitiveUrl } from "./model";

function checkUrl(target: Bookmark["target"], current?: Bookmark["target"]) {
  if (target.type !== "url" || (current?.type === "url" && current.url === target.url)) return;
  if (sensitiveUrl(target.url)) throw new Error("Remove credentials or signatures before saving this URL.");
}

interface StoreData {
  schemaVersion: number;
  manualOrder?: boolean;
  bookmarks: Bookmark[];
}

export class BookmarksStore extends Common.Store.ExtensionStore<StoreData> {
  bookmarks: Bookmark[] = [];

  constructor() {
    super({ configName: "bookmarks", defaults: { schemaVersion: 1, bookmarks: [] } });
    makeObservable(this, { bookmarks: observable, fromStore: action, create: action, update: action, remove: action, togglePin: action, move: action });
  }

  fromStore(data: Partial<StoreData>) {
    const entries = decodeBookmarks(data);
    if (!data.manualOrder) entries.sort((a, b) => a.name.localeCompare(b.name));
    this.bookmarks = entries.sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }

  toJSON(): StoreData {
    return { schemaVersion: 1, manualOrder: true, bookmarks: toJS(this.bookmarks) };
  }

  create(bookmark: Bookmark) {
    if (!isBookmark(bookmark)) throw new Error("Invalid bookmark.");
    checkUrl(bookmark.target);
    if (this.bookmarks.some(entry => entry.id === bookmark.id)) throw new Error("Bookmark already exists.");
    this.bookmarks.push({ ...bookmark, pinned: false });
  }

  update(bookmark: Bookmark) {
    if (!isBookmark(bookmark)) throw new Error("Invalid bookmark.");
    const entry = this.bookmarks.find(item => item.id === bookmark.id);
    if (!entry) throw new Error("This bookmark was deleted. Close the editor and create a new bookmark.");
    checkUrl(bookmark.target, entry.target);
    // Order and pin status belong to the live store, not to the editor snapshot.
    entry.name = bookmark.name;
    entry.target = bookmark.target;
  }

  remove(id: string) {
    this.bookmarks = this.bookmarks.filter((entry) => entry.id !== id);
  }

  togglePin(id: string) {
    const bookmark = this.bookmarks.find((entry) => entry.id === id);
    if (!bookmark) return;
    this.remove(id);
    bookmark.pinned = !bookmark.pinned;
    const firstRegular = this.bookmarks.findIndex(entry => !entry.pinned);
    if (bookmark.pinned && firstRegular >= 0) this.bookmarks.splice(firstRegular, 0, bookmark);
    else this.bookmarks.push(bookmark);
  }

  move(id: string, targetId: string) {
    const from = this.bookmarks.findIndex(entry => entry.id === id);
    const to = this.bookmarks.findIndex(entry => entry.id === targetId);
    if (from < 0 || to < 0 || this.bookmarks[from].pinned !== this.bookmarks[to].pinned) {
      throw new Error("Move bookmarks within the same pin group.");
    }
    if (from === to) return;
    const [entry] = this.bookmarks.splice(from, 1);
    this.bookmarks.splice(to, 0, entry);
  }
}
