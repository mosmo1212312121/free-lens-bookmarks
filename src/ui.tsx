import { Renderer } from "@freelensapp/extensions";
import React, { useState } from "react";
import { observer } from "mobx-react";
import { BookmarksClient, reportError } from "./client";
import { describeTarget, sensitiveUrl, validSearch, isWebUrl, type Bookmark } from "./model";
import { newPodSearch } from "./pod-search";
import { listTitle, supportedLists } from "./catalog";

const { Icon, Button, Dialog, ConfirmDialog } = Renderer.Component;

const styles = `
.freelens-bookmarks { color: var(--textColorPrimary); font: inherit; letter-spacing: 0; }
.freelens-bookmarks.page { padding: 24px; height: 100%; overflow: auto; }
.freelens-bookmarks h1 { margin: 0; font-size: 22px; }
.freelens-bookmarks h2 { margin: 0 0 16px; font-size: 18px; }
.freelens-bookmarks .toolbar { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin-bottom: 20px; }
.freelens-bookmarks .toolbar h1 { margin-right: auto; }
.freelens-bookmarks input:not([type=checkbox]), .freelens-bookmarks select { min-width: 0; width: 100%; padding: 8px; border: 1px solid var(--borderColor); border-radius: 4px; background: var(--mainBackground); color: inherit; font: inherit; }
.freelens-bookmarks .filters { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin-bottom: 16px; }
.freelens-bookmarks .filters input[type=search] { flex: 1 1 200px; }
.freelens-bookmarks .filters label { display: flex; gap: 6px; align-items: center; }
.freelens-bookmarks .row { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 12px; align-items: center; padding: 12px 0; border-top: 1px solid var(--borderColor); }
.freelens-bookmarks .grip { cursor: grab; background: transparent; color: var(--textColorSecondary); border: none; padding: 4px; display: flex; }
.freelens-bookmarks .grip > * { pointer-events: none; }
.freelens-bookmarks .grip:hover, .freelens-bookmarks .grip:focus-visible { color: var(--textColorAccent); }
.freelens-bookmarks .grip:disabled { opacity: .35; cursor: default; }
.freelens-bookmarks .row.dragging { opacity: .5; }
.freelens-bookmarks .row.before { box-shadow: inset 0 2px var(--textColorAccent, #00bfa5); }
.freelens-bookmarks .row.after { box-shadow: inset 0 -2px var(--textColorAccent, #00bfa5); }
.freelens-bookmarks .name { padding: 0; border: 0; background: none; color: inherit; text-align: left; cursor: pointer; font: inherit; font-weight: 600; overflow-wrap: anywhere; }
.freelens-bookmarks .target { margin-top: 4px; color: var(--textColorSecondary); overflow-wrap: anywhere; }
.freelens-bookmarks .actions { display: flex; flex-wrap: wrap; gap: 6px; }
.freelens-bookmarks .tool { display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; padding: 4px; border: 1px solid var(--borderColor); border-radius: 4px; color: inherit; background: var(--secondaryBackground); cursor: pointer; }
.freelens-bookmarks .tool[aria-pressed=true] { color: var(--textColorAccent); }
.freelens-bookmarks .tool:focus-visible, .freelens-bookmarks .name:focus-visible { outline: 2px solid var(--textColorAccent); outline-offset: 2px; }
.freelens-bookmarks.editor { width: min(480px, calc(100vw - 48px)); max-height: calc(100vh - 48px); overflow: auto; padding: 24px; background: var(--dialogBackground); }
.freelens-bookmarks .field { display: grid; gap: 6px; margin-bottom: 16px; }
.freelens-bookmarks .footer { display: flex; justify-content: flex-end; gap: 12px; margin-top: 20px; }
.freelens-bookmarks .error { color: var(--colorError); overflow-wrap: anywhere; }
@media (max-width: 520px) { .freelens-bookmarks.page { padding: 12px; } .freelens-bookmarks .actions { grid-column: 2; } .freelens-bookmarks .row { grid-template-columns: auto minmax(0, 1fr); } }
`;

const Tool = ({ label, icon, pressed, onClick }: { label: string; icon: string; pressed?: boolean; onClick: () => void }) => (
  <button type="button" className="tool" title={label} aria-label={label} aria-pressed={pressed} onClick={onClick}><Icon material={icon} /></button>
);

export const newUrlBookmark = (): Bookmark => ({ id: crypto.randomUUID(), name: "", pinned: false, target: { type: "url", url: "" } });

export const BookmarksPage = observer(({ client }: { client: BookmarksClient }) => {
  const [query, setQuery] = useState("");
  const [dragId, setDragId] = useState("");
  const [overId, setOverId] = useState("");
  const clearDrag = () => { setDragId(""); setOverId(""); };
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const clusters = Renderer.Catalog.getAllClusters();
  const addSearch = () => {
    const cluster = Renderer.Catalog.getActiveCluster() ?? (clusters.length === 1 ? clusters[0] : { id: "", name: "" });
    client.edit(newPodSearch(cluster));
  };
  const addList = () => {
    const cluster = Renderer.Catalog.getActiveCluster() ?? clusters[0];
    if (cluster) client.edit({ id: crypto.randomUUID(), name: `${cluster.name}: Deployments`, pinned: false, target: { type: "list", clusterId: cluster.id, clusterName: cluster.name, listId: "deployments" } });
  };
  const entries = client.bookmarks.filter((entry) => (!pinnedOnly || entry.pinned) && `${entry.name} ${describeTarget(entry)}`.toLowerCase().includes(query.toLowerCase()));
  const source = entries.findIndex(entry => entry.id === dragId);
  const canMove = (from: number, to: number) => !query && from !== to && !!entries[from] && !!entries[to] &&
    entries[from].pinned === entries[to].pinned;
  const move = (from: number, to: number) => {
    clearDrag();
    if (canMove(from, to)) void client.move(entries[from].id, entries[to].id).catch(reportError);
  };
  const remove = async (bookmark: Bookmark) => {
    if (await ConfirmDialog.confirm({ message: <>Remove bookmark <strong>{bookmark.name}</strong>?</>, labelOk: "Remove" })) await client.mutate("remove", bookmark.id);
  };
  return (
    <section className="freelens-bookmarks page">
      <style>{styles}</style>
      <div className="toolbar"><h1>Bookmarks</h1>
        <Button disabled={!clusters.length} onClick={addSearch}><Icon material="search" /> Add Pod Search</Button>
        <Button onClick={() => client.edit(newUrlBookmark())}><Icon material="add_link" /> Add URL</Button>
        <Button disabled={!clusters.length} onClick={addList}><Icon material="playlist_add" /> Add List</Button>
      </div>
      <div className="filters"><input type="search" aria-label="Search bookmarks" placeholder="Search bookmarks" value={query} onChange={(event) => setQuery(event.target.value)} />
        <label><input type="checkbox" checked={pinnedOnly} onChange={(event) => setPinnedOnly(event.target.checked)} />Pinned</label>
      </div>
      {client.loading ? <p role="status">Loading bookmarks...</p> : client.error ? <div role="alert" className="error">{client.error} <Button onClick={() => { void client.refresh(); }}>Retry</Button></div> : !entries.length ? <p>No bookmarks</p> : entries.map((bookmark, index) => (
        <div key={bookmark.id}
          className={`row ${dragId === bookmark.id ? "dragging" : overId === bookmark.id ? (source < index ? "after" : "before") : ""}`}
          onDragOver={event => {
            if (!canMove(source, index)) { setOverId(""); return; }
            event.preventDefault();
            event.dataTransfer.dropEffect = "move";
            setOverId(bookmark.id);
          }}
          onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOverId(""); }}
          onDrop={event => { event.preventDefault(); move(source, index); }}>
          <button type="button" className="grip" draggable={!query} disabled={!!query}
            title={query ? "Clear search to reorder" : "Drag or press ↑ / ↓ to reorder"}
            aria-label={`Reorder ${bookmark.name}`} aria-keyshortcuts="ArrowUp ArrowDown"
            onDragStart={event => {
              event.dataTransfer.effectAllowed = "move";
              event.dataTransfer.setData("application/x-freelens-bookmark", bookmark.id);
              setDragId(bookmark.id);
            }}
            onDragEnd={clearDrag}
            onKeyDown={event => {
              if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
              event.preventDefault();
              move(index, index + (event.key === "ArrowUp" ? -1 : 1));
            }}><Icon material="drag_indicator" /></button>
          <div><button type="button" className="name" onClick={() => { void client.open(bookmark).catch(reportError); }}>{bookmark.name}</button><div className="target">{bookmark.target.type === "list" ? `${bookmark.target.clusterName}: ${listTitle(bookmark.target.listId)}` : describeTarget(bookmark)}</div></div>
          <div className="actions">
            <Tool label={`Open ${bookmark.name}`} icon="open_in_new" onClick={() => { void client.open(bookmark).catch(reportError); }} />
            <Tool label={bookmark.pinned ? "Unpin bookmark" : "Pin bookmark"} icon="push_pin" pressed={bookmark.pinned} onClick={() => { void client.mutate("pin", bookmark.id).catch(reportError); }} />
            <Tool label={`Edit ${bookmark.name}`} icon="edit" onClick={() => client.edit(bookmark, "update")} />
            <Tool label={`Remove ${bookmark.name}`} icon="delete_outline" onClick={() => { void remove(bookmark).catch(reportError); }} />
          </div>
        </div>
      ))}
    </section>
  );
});

const BookmarkForm = ({ client, draft }: { client: BookmarksClient; draft: Bookmark }) => {
  const [name, setName] = useState(draft.name);
  const hiddenUrl = draft.target.type === "url" && sensitiveUrl(draft.target.url);
  const [url, setUrl] = useState(draft.target.type === "url" && !hiddenUrl ? draft.target.url : "");
  const keepUrl = hiddenUrl && url === "";
  const blockedUrl = sensitiveUrl(url.trim());
  const validUrl = keepUrl || (isWebUrl(url.trim()) && !blockedUrl);
  const [clusterId, setClusterId] = useState(draft.target.type !== "url" ? draft.target.clusterId : "");
  const [listId, setListId] = useState(draft.target.type === "list" ? draft.target.listId : "deployments");
  const search = draft.target.type === "pod-search" ? draft.target : undefined;
  const [namespace, setNamespace] = useState(search?.namespace ?? "");
  const [service, setService] = useState(search?.serviceName ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const clusters = Renderer.Catalog.getAllClusters();
  const valid = name.trim().length > 0 && name.length <= 4096 && (draft.target.type !== "url" || validUrl) && (!search || validSearch(namespace.trim(), service.trim())) &&
    ((draft.target.type !== "list" && !search) || clusters.some((cluster) => cluster.id === clusterId));
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    try {
      let target = draft.target;
      if (target.type === "url" && !keepUrl) target = { type: "url", url: url.trim() };
      if (target.type === "list") target = { type: "list", clusterId, clusterName: clusters.find((cluster) => cluster.id === clusterId)!.name, listId };
      if (search) target = { type: "pod-search", clusterId, clusterName: clusters.find(c => c.id === clusterId)!.name,
        namespace: namespace.trim(), serviceName: service.trim() };
      await client.mutate(client.draftMode, { ...draft, name: name.trim(), target });
      client.close();
    } catch (failure) { setError(failure instanceof Error ? failure.message : String(failure)); }
    finally { setBusy(false); }
  };
  return <form className="freelens-bookmarks editor" onSubmit={(event) => { void save(event); }}>
    <style>{styles}</style><h2>{client.draftMode === "update" ? "Edit Bookmark" : search ? "Add Pod Search Bookmark" : "Add Bookmark"}</h2>
    <label className="field">Name<input autoFocus required maxLength={4096} value={name} onChange={(event) => setName(event.target.value)} /></label>
    {draft.target.type === "url" && <label className="field">URL
      <input type={blockedUrl ? "password" : "url"} autoComplete="off" spellCheck={false} required={!hiddenUrl}
        value={url} onChange={(event) => setUrl(event.target.value)}
        placeholder={hiddenUrl ? describeTarget(draft) : "https://example.com"} aria-invalid={url !== "" && !validUrl} />
    </label>}
    {hiddenUrl && <p>Saved URL hidden. Leave blank to keep it or enter a replacement without credentials.</p>}
    {blockedUrl && <p role="alert" className="error">
      This URL may contain credentials. Remove tokens or signatures before saving.
    </p>}
    {(draft.target.type === "list" || search) && <>
      <label className="field">Cluster<select value={clusterId} onChange={(event) => setClusterId(event.target.value)}>{search && !clusterId && <option value="" disabled>Select cluster</option>}{clusters.map((cluster) => <option key={cluster.id} value={cluster.id}>{cluster.name}</option>)}</select></label>
    </>}
    {search && <>
      <label className="field">Namespace<input required maxLength={63} placeholder="migration" value={namespace} onChange={e => setNamespace(e.target.value)} /></label>
      <label className="field">Service name<input required maxLength={251} placeholder="profile-service" value={service} onChange={e => setService(e.target.value)} /></label>
      <p className="target">Check the prefix before saving. Pods search matches “{service.trim() || "service"}-” anywhere. Omit -*.</p>
      {namespace && service && !validSearch(namespace.trim(), service.trim()) && <p role="alert">Check the namespace and service name. Use lowercase names without wildcards.</p>}
    </>}
    {draft.target.type === "list" && <>
      <label className="field">List<select value={listId} onChange={(event) => setListId(event.target.value)}>{supportedLists.map((list) => <option key={list.id} value={list.id}>{list.title}</option>)}</select></label>
    </>}
    {draft.target.type === "resource" && <p className="target">{describeTarget(draft)}</p>}
    {error && <p role="alert" className="error">{error}</p>}
    <div className="footer"><Button type="button" disabled={busy} onClick={() => client.close()}>Cancel</Button><Button type="submit" primary disabled={!valid || busy} waiting={busy}>Save</Button></div>
  </form>;
};

export const BookmarkEditor = observer(({ client }: { client: BookmarksClient }) => (
  <Dialog isOpen={!!client.draft} close={() => client.close()}>{client.draft && <BookmarkForm key={client.draft.id} client={client} draft={client.draft} />}</Dialog>
));
