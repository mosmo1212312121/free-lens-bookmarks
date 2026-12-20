const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const vm = require("node:vm");

const exportsObject = {};
vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, "../src/model.ts"), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports: exportsObject, URL, URLSearchParams, Set });
const { isWebUrl, isBookmark, decodeBookmarks, resourceSelfLink } = exportsObject;
const bookmark = { id: "one", name: "Deployment", pinned: false, target: {
  type: "resource", clusterId: "cluster-a", clusterName: "A", kind: "Deployment", apiVersion: "apps/v1",
  name: "nginx", namespace: "default", selfLink: "/apis/apps/v1/namespaces/default/deployments/nginx",
} };

test("URL validation rejects scripts, local files and embedded credentials", () => {
  for (const url of ["javascript:alert(1)", "file:///etc/passwd", "data:text/html,test", "https://user:pass@example.com", "invalid"]) {
    assert.equal(isWebUrl(url), false);
  }
  assert.equal(isWebUrl("https://example.com"), true);
  assert.equal(isWebUrl("http://localhost:8080"), true);
});

test("Deployment reference survives persistence with cluster and namespace", () => {
  assert.equal(isBookmark(bookmark), true);
  const decoded = decodeBookmarks(JSON.parse(JSON.stringify({ schemaVersion: 1, bookmarks: [bookmark] })));
  assert.equal(JSON.stringify(decoded), JSON.stringify([bookmark]));
  assert.equal(resourceSelfLink({ apiVersion: "apps/v1", plural: "deployments", name: "nginx", namespace: "default" }), bookmark.target.selfLink);
});

test("corrupt data, unsupported schema and duplicate IDs are filtered", () => {
  for (const data of [null, {}, { schemaVersion: 2, bookmarks: [bookmark] }]) assert.equal(decodeBookmarks(data).length, 0);
  assert.equal(decodeBookmarks({ schemaVersion: 1, bookmarks: [null, bookmark, bookmark, { ...bookmark, target: null }] }).length, 1);
});

test("resource links cannot become external, query injections or another reference", () => {
  for (const selfLink of ["https://evil.example/", "//evil.example/", "/apis/apps/v1/namespaces/other/deployments/nginx", `${bookmark.target.selfLink}?kubeconfig=secret`, "/apis/apps/v1/namespaces/default/../nginx"]) {
    assert.equal(isBookmark({ ...bookmark, target: { ...bookmark.target, selfLink } }), false);
  }
});
test("pod searches coexist with schema 1 resources and reject malformed selectors", () => {
  const target = { type: "pod-search", namespace: "migration", serviceName: "profile-service", clusterId: "cluster-a", clusterName: "A" };
  const entry = { ...bookmark, id: "two", target };
  assert.equal(decodeBookmarks({schemaVersion:1, bookmarks:[bookmark,entry]}).length,2);
  for (const change of [{namespace:""}, {namespace:"a/b"}, {namespace:"a".repeat(64)}, {serviceName:"svc-*"}, {serviceName:"svc&x=y"}, {clusterId:""}])
    assert.equal(isBookmark({...entry,target:{...target,...change}}),false);
});

test("Pod search keeps workload names and removes generated suffixes", () => {
  const api = {};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path.join(__dirname, "../src/pod-search.ts"), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { exports: api });
  const owner = (kind, name) => ({ kind, name, controller: true });
  const cases = [
    ["api-v2-7654-ab123", [owner("ReplicaSet","api-v2-7654")], "7654", "api-v2"],
    ["api-767fbc9bdf-zb24q", [owner("ReplicaSet","api-767fbc9bdf")], undefined, "api"],
    ["db-2024-0", [owner("StatefulSet","db-2024")], undefined, "db-2024"],
    ["agent-2vd9p", [owner("DaemonSet","agent")], undefined, "agent"],
    ["api-v2-767fbc9bdf-zb24q", [], undefined, "api-v2"],
    ["custom-api-xzzqt", [], undefined, "custom-api"],
    ["standalone", [], undefined, ""],
    ["db-1", [], undefined, "db"],
    ["web-123", [{kind:"Job",name:"unrelated"}], undefined, "web"],
  ];
  for (const [name, owners, hash, expected] of cases) assert.equal(api.podPrefix(name, owners, hash), expected);
});

test("RBAC names support colons in raw and encoded FreeLens paths", () => {
  for (const kind of ["Role","ClusterRole","RoleBinding","ClusterRoleBinding"]) {
    const namespace = kind.startsWith("Cluster") ? undefined : "qa";
    const apiVersion = "rbac.authorization.k8s.io/v1";
    const name = "system:discovery";
    const path = resourceSelfLink({apiVersion,namespace,plural:kind.toLowerCase()+"s",name});
    for (const selfLink of [path,path.replaceAll("%3A", ":")]) {
      assert.ok(isBookmark({...bookmark,target:{...bookmark.target,kind,namespace,apiVersion,name,selfLink}}));
    }
  }
});

test("resource links bind kind, group, version, namespace scope, plural and name", () => {
  const valid = bookmark.target;
  for (const change of [
    {kind:"Pod"}, {kind:"Unknown"}, {selfLink:valid.selfLink.replace("deployments","secrets")},
    {namespace:undefined,selfLink:"/apis/apps/v1/deployments/nginx"},
    {apiVersion:"apps/..",selfLink:valid.selfLink.replace("/v1/","/../")},
    {apiVersion:"wrong/v1",selfLink:valid.selfLink.replace("/apps/","/wrong/")},
    {name:"x:y",selfLink:valid.selfLink.replace("nginx","x:y")},
  ]) assert.equal(isBookmark({...bookmark,target:{...valid,...change}}),false);
});

test("credential parameters are detected and masked without invalidating legacy links", () => {
  for (const suffix of ["?token=x", "?API-Key=x", "#access_token=x", "#/return?id_token=x", "?X-Amz-Signature=x", "?%74oken=x",
    "?page=2&clientSecret=x", "#token=x?extra=2", "#/callback?refreshToken=x", "?q=a&key=x&key=y"]) {
    const url = "https://example.com/"+suffix;
    assert.equal(exportsObject.sensitiveUrl(url),true);
    const entry = {...bookmark,target:{type:"url",url}};
    assert.equal(isBookmark(entry),true);
    assert.equal(exportsObject.describeTarget(entry),"https://example.com/…");
    assert.equal(entry.target.url,url);
  }
  const safe = "https://example.org/?page=2#details";
  assert.equal(exportsObject.sensitiveUrl(safe),false);
  assert.equal(exportsObject.describeTarget({...bookmark,target:{type:"url",url:safe}}),safe);
  assert.equal(exportsObject.sensitiveUrl("bad url"),false);
});
