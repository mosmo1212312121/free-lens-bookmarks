const assert = require("node:assert/strict");
const { test, before, afterEach } = require("node:test");
const React = require("react");
const Mobx = require("mobx");
const MobxReact = require("mobx-react");

const handlers = new Map();
const broadcasts = [];
const navigations = [];
const browserLinks = [];
const diskWrites = [];
const syncDisposers = [];
let persisted;
let activeCluster;
class Extension {}
class Store {
  loadExtension() {
    this.fromStore(persisted ?? { schemaVersion: 1, bookmarks: [] });
    syncDisposers.push(Mobx.reaction(() => this.toJSON(), (snapshot) => diskWrites.push(structuredClone(snapshot))));
  }
}
afterEach(() => {
  syncDisposers.splice(0).forEach((dispose) => dispose());
  activeCluster = undefined;
});
class Ipc {
  static createInstance(...args) {
    this.creating = this.name;
    try { return new this(...args); }
    finally { this.creating = false; }
  }
  constructor() {
    if (!this.constructor.creating) throw new Error("Use createInstance for host IPC");
  }
  handle(channel, handler) { handlers.set(channel, handler); }
  broadcast(channel, data) { broadcasts.push({ channel, data }); }
  listen() { return () => {}; }
  async invoke(channel, ...args) { return structuredClone(await handlers.get(channel)({}, ...structuredClone(args))); }
}
const resourceModels = new Proxy({}, { get: (_target, name) => {
  if (name === "menuItemFor") return (model, options) => ({ kind: model.kind, apiVersions: ["v1"], components: options });
  return { kind: name };
} });
globalThis.FreelensExtensionApi = {
  React, Mobx, MobxReact,
  Common: {
    Store: { ExtensionStore: Store },
    Clusters: { ClusterConnectionStatus: { CONNECTED: "connected" } },
    Catalog: { WebLink: class {
      constructor(data) { this.data = data; }
      async onRun() { browserLinks.push(this.data.spec.url); }
    } },
  },
  Main: {
    LensExtension: Extension, Ipc,
    Catalog: { getClusterById: (id) => id === "cluster-a" ? { id } : undefined },
    Navigation: { navigate: async (route) => { navigations.push(route); } },
  },
  Renderer: {
    LensExtension: Extension, Ipc, K8sApi: resourceModels,
    Catalog: { getActiveCluster: () => activeCluster, getAllClusters: () => [] },
    Component: { Icon: "host-icon", MenuItem: "host-menu-item" },
  },
};
let MainExtension;
let RendererExtension;
before(async () => {
  MainExtension = (await import("../dist/main.js")).default;
  RendererExtension = (await import("../dist/renderer.js")).default;
});
const deployment = { id: "deployment", name: "A: nginx", pinned: false, target: {
  type: "resource", clusterId: "cluster-a", clusterName: "A", kind: "Deployment", apiVersion: "apps/v1",
  name: "nginx", namespace: "default", selfLink: "/apis/apps/v1/namespaces/default/deployments/nginx",
} };
const invoke = (channel, ...args) => handlers.get(channel)({}, ...args);

test("main store supports save, rename, pin, restart round-trip, remove and broadcast", async () => {
  const extension = new MainExtension();
  extension.onActivate();
  await invoke("create", deployment);
  assert.equal(diskWrites.at(-1).bookmarks[0].name, deployment.name);
  await invoke("pin", deployment.id);
  assert.equal(diskWrites.at(-1).bookmarks[0].pinned, true);
  const pinned = invoke("snapshot").bookmarks[0];
  assert.equal(pinned.pinned, true);
  await invoke("update", { ...pinned, name: "Renamed" });
  assert.equal(diskWrites.at(-1).bookmarks[0].name, "Renamed");
  persisted = JSON.parse(JSON.stringify(invoke("snapshot")));
  extension.onDeactivate();
  const restarted = new MainExtension();
  restarted.onActivate();
  assert.equal(invoke("snapshot").bookmarks[0].name, "Renamed");
  assert.equal(invoke("snapshot").bookmarks[0].pinned, true);
  await invoke("remove", deployment.id);
  assert.equal(invoke("snapshot").bookmarks.length, 0);
  assert.ok(broadcasts.some(({ channel }) => channel === "changed"));
  restarted.onDeactivate();
  persisted = undefined;
});

test("cross-cluster request navigates the root and can only be consumed by the target cluster once", async () => {
  const extension = new MainExtension();
  extension.onActivate();
  await invoke("open", deployment);
  assert.equal(navigations.at(-1), "/cluster/cluster-a");
  assert.equal(invoke("take-pending", "cluster-b"), undefined);
  assert.equal(invoke("take-pending", "cluster-a").target.selfLink, deployment.target.selfLink);
  assert.equal(invoke("take-pending", "cluster-a"), undefined);
  await assert.rejects(() => invoke("open", { ...deployment, target: { ...deployment.target, clusterId: "missing" } }), /no longer available/);
  await assert.rejects(() => invoke("open", { ...deployment, target: { ...deployment.target, selfLink: "https://evil.example" } }), /Invalid/);
  extension.onDeactivate();
});

test("IPC rejects malformed persisted data and dangerous URLs", () => {
  const extension = new MainExtension();
  extension.onActivate();
  for (const invalid of [null, {}, { ...deployment, target: null }, { id: "x", name: "x", pinned: false, target: { type: "url", url: "javascript:alert(1)" } }]) {
    assert.throws(() => invoke("create", invalid), /Invalid/);
  }
  assert.equal(invoke("snapshot").bookmarks.length, 0);
  extension.onDeactivate();
});

test("renderer registers Deployment menu, pages and commands, opens HTTP(S) through host and blocks unsafe URLs", async () => {
  const extension = new RendererExtension();
  assert.ok(extension.kubeObjectMenuItems.some(({ kind }) => kind === "Deployment"));
  const { MenuItem } = extension.kubeObjectMenuItems.find(({ kind }) => kind === "Deployment").components;
  activeCluster = { id: "cluster-a", name: "A" };
  const kubeObject = {
    kind: "Deployment",
    apiVersion: "apps/v1",
    selfLink: deployment.target.selfLink,
    getNs: () => "default",
    getName: () => "nginx",
  };
  const menuItem = MenuItem({ object: kubeObject, toolbar: false });
  assert.equal(menuItem.type, "host-menu-item");
  assert.equal(menuItem.props.icon, "bookmark");
  assert.equal(menuItem.props.children, "Bookmark...");
  menuItem.props.onClick();
  assert.equal(extension.client.draft.name, "A: Deployment default/nginx");
  assert.deepEqual(extension.client.draft.target, deployment.target);
  assert.equal(extension.client.draft.pinned, false);
  assert.equal(extension.globalPages[0].id, "bookmarks");
  assert.equal(extension.clusterPageMenus[0].target.pageId, "cluster-bookmarks");
  assert.equal(extension.commands.length, 2);
  const urlBookmark = { id: "url", name: "Website", pinned: false, target: { type: "url", url: "https://example.com" } };
  extension.client.receive({ schemaVersion: 1, bookmarks: [urlBookmark] });
  await extension.client.open(extension.client.bookmarks[0]);
  assert.equal(browserLinks.at(-1), urlBookmark.target.url);
  await assert.rejects(() => extension.client.open({ ...urlBookmark, target: { type: "url", url: "file:///etc/passwd" } }), /Invalid/);
});

test("observable resource and list bookmarks cross IPC when opened and edited", async () => {
  const main = new MainExtension();
  main.onActivate();
  const renderer = new RendererExtension();
  const list = { id: "list", name: "Deployments", pinned: false, target: {
    type: "list", clusterId: "cluster-a", clusterName: "A", listId: "deployments",
  } };
  renderer.client.receive({ schemaVersion: 1, bookmarks: [deployment, list] });
  for (const bookmark of renderer.client.bookmarks) {
    assert.equal(Mobx.isObservable(bookmark.target), true);
    await renderer.client.open(bookmark);
    assert.equal(invoke("take-pending", "cluster-a").id, bookmark.id);
    await renderer.client.mutate("create", { ...bookmark, name: "Edited" });
    assert.equal(invoke("snapshot").bookmarks.find((entry) => entry.id === bookmark.id).name, "Edited");
  }
  main.onDeactivate();
});
test("legacy display, movement, pin boundaries, edits and restart preserve bookmark data", async () => {
  const row = (id, pinned = false) => ({ ...deployment, id, name:id, pinned });
  persisted = { schemaVersion: 1, bookmarks: [row("z"),row("b",true),row("a",true),row("y")] };
  const main = new MainExtension();
  main.onActivate();
  const ids = () => invoke("snapshot").bookmarks.map(b => b.id).join("");
  assert.equal(ids(),"abyz");
  const renderer = new RendererExtension();
  await renderer.client.move("z","y");
  await renderer.client.move("a","b");
  assert.equal(ids(),"bazy");
  assert.equal(renderer.client.bookmarks.map(b=>b.id).join(""),"bazy");
  assert.throws(()=>invoke("move","b","z"),/same pin group/);
  assert.throws(()=>invoke("move","unknown","z"),/same pin group/);
  assert.throws(()=>invoke("move",null,"z"),/Invalid/);
  invoke("create",row("c"));
  invoke("update",{...row("y"),name:"First"});
  assert.equal(ids(),"bazyc");
  invoke("pin","c");
  assert.equal(ids(),"baczy");
  invoke("pin","a");
  assert.equal(ids(),"bczya");
  invoke("move","a","z");
  assert.equal(ids(),"bcazy");
  persisted = structuredClone(diskWrites.at(-1));
  main.onDeactivate();
  const restarted = new MainExtension();
  restarted.onActivate();
  assert.equal(ids(),"bcazy");
  assert.deepEqual(invoke("snapshot").bookmarks.at(-1).target, deployment.target);
  restarted.onDeactivate();
  persisted = undefined;
});

test("resource actions stay in row menus and Pod rows offer only saved searches", () => {
  const extension = new RendererExtension();
  const podActions = [];
  for (const { kind, components } of extension.kubeObjectMenuItems) {
    const object = { kind };
    assert.equal(components.MenuItem({ object, toolbar: true }), null, kind);
    const rowAction = components.MenuItem({ object, toolbar: false });
    if (kind === "Pod") podActions.push(rowAction.props.children);
    else assert.equal(rowAction.props.children, "Bookmark...", kind);
  }
  assert.deepEqual(podActions, ["Add Pod Search Bookmark"]);
});

for (const operation of ["pin", "remove"]) {
  test(`stale edit cannot undo ${operation} in another frame`, async () => {
    const main = new MainExtension();
    main.onActivate();
    const editor = new RendererExtension().client;
    const other = new RendererExtension().client;
    await editor.mutate("create", deployment);
    await editor.mutate("create", {...deployment, id:"second"});
    editor.edit(editor.bookmarks[1], "update");
    await other.mutate(operation, "second");
    editor.receive(invoke("snapshot"));
    const change = editor.mutate(editor.draftMode, {...editor.draft, name:"Changed"});
    if (operation === "remove") {
      await assert.rejects(change, /deleted/);
      assert.deepEqual(invoke("snapshot").bookmarks, [deployment]);
    } else {
      await change;
      assert.deepEqual(invoke("snapshot").bookmarks, [
        {...deployment, id:"second", pinned:true, name:"Changed"}, deployment,
      ]);
    }
    assert.throws(() => invoke("create", deployment), /already exists/);
    main.onDeactivate();
  });
}

test("rejected navigation cannot be consumed during navigation or after reconnect", async () => {
  const main = new MainExtension();
  main.onActivate();
  const nav = globalThis.FreelensExtensionApi.Main.Navigation;
  const original = nav.navigate;
  try {
    nav.navigate = async () => {
      assert.equal(invoke("take-pending", "cluster-a"), undefined);
      throw new Error("offline");
    };
    await assert.rejects(invoke("open", deployment), /offline/);
    assert.equal(invoke("take-pending", "cluster-a"), undefined);
  } finally { nav.navigate = original; main.onDeactivate(); }
});

test("late failure cannot clear a newer request", async () => {
  const main = new MainExtension();
  main.onActivate();
  const nav = globalThis.FreelensExtensionApi.Main.Navigation;
  const original = nav.navigate;
  try {
    let fail;
    nav.navigate = () => new Promise((_, reject) => { fail = reject; });
    const first = invoke("open", deployment);
    nav.navigate = original;
    await invoke("open", {...deployment, id:"later"});
    fail(new Error("offline"));
    await assert.rejects(first, /offline/);
    assert.equal(invoke("take-pending", "cluster-a").id, "later");
    assert.equal(invoke("take-pending", "cluster-a"), undefined);
  } finally { nav.navigate = original; main.onDeactivate(); }
});

test("direct IPC blocks sensitive creates and replacements before any store mutation", () => {
  const main = new MainExtension();
  main.onActivate();
  const clean = { ...deployment, target: { type: "url", url: "https://example.org/?page=1" } };
  invoke("create", clean);
  const writes = diskWrites.length;
  for (const suffix of ["?api_key=demo", "#/login?access_token=demo", "?%73ig=demo", "?X-Amz-Signature=demo"]) {
    const next = { ...clean, name: "Changed", target: { type: "url", url: "https://example.org/" + suffix } };
    assert.throws(() => invoke("create", { ...next, id: "new" }), /Remove credentials/);
    assert.throws(() => invoke("update", next), /Remove credentials/);
  }
  assert.deepEqual(invoke("snapshot").bookmarks, [clean]);
  assert.equal(diskWrites.length, writes);
  main.onDeactivate();
});

test("legacy URLs open unchanged and may be renamed or cleaned but never replaced with a new secret", async () => {
  const legacy = { id: "old", name: "Old", pinned: true, target: { type: "url", url: "https://example.org/#token=demo" } };
  persisted = { schemaVersion: 1, manualOrder: true, bookmarks: [legacy, deployment] };
  const main = new MainExtension();
  main.onActivate();
  try {
    const renamed = { ...legacy, name: "Renamed" };
    invoke("update", renamed);
    const saved = invoke("snapshot").bookmarks;
    assert.deepEqual(saved, [renamed, deployment]);
    await new RendererExtension().client.open(saved[0]);
    assert.equal(browserLinks.at(-1), legacy.target.url);
    assert.throws(() => invoke("update", { ...legacy, target: { type: "url", url: "https://example.org/?sig=demo" } }), /Remove credentials/);
    const cleaned = { ...renamed, target: { type: "url", url: "https://example.org/" } };
    invoke("update", cleaned);
    assert.throws(() => invoke("update", legacy), /Remove credentials/);
    assert.deepEqual(invoke("snapshot").bookmarks, [cleaned, deployment]);
  } finally {
    main.onDeactivate();
    persisted = undefined;
  }
});

test("0.1.6 manual order, pins and mixed targets round-trip without changes", () => {
  const entries = [
    {...deployment,id:"p",pinned:true},
    {...deployment,id:"z",name:"Zulu",target:{type:"pod-search",clusterId:"cluster-a",clusterName:"A",namespace:"qa",serviceName:"api"}},
    {...deployment,id:"a",name:"Alpha",target:{type:"url",url:"https://example.org/?token=demo"}},
  ];
  persisted = { schemaVersion:1, manualOrder:true, bookmarks:entries };
  const main = new MainExtension();
  main.onActivate();
  assert.deepEqual(invoke("snapshot"),persisted);
  main.onDeactivate();
  persisted = undefined;
});
