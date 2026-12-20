export interface Bookmark {
  id: string;
  name: string;
  pinned: boolean;
  target:
    | { type: "url"; url: string }
    | { type: "resource"; clusterId: string; clusterName: string; kind: string; apiVersion: string; name: string; namespace?: string; selfLink: string }
    | { type: "pod-search"; clusterId: string; clusterName: string; namespace: string; serviceName: string }
    | { type: "list"; clusterId: string; clusterName: string; listId: string };
}

export const isWebUrl = (value: string): boolean => {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
};

// Keep this separate from isBookmark so older signed links still load and open.
const credentialKey = /^(?:accessToken|idToken|refreshToken|token|apiKey|key|password|passwd|secret|clientSecret|auth|authorization|signature|sig|xAmzSignature|xAmzSecurityToken|xGoogSignature)$/i;
export const sensitiveUrl = (value: string): boolean => {
  if (!isWebUrl(value)) return false;
  const url = new URL(value);
  const fragment = url.hash.slice(1);
  const parts = [url.searchParams, new URLSearchParams(fragment)];
  if (fragment.includes("?")) parts.push(new URLSearchParams(fragment.slice(fragment.indexOf("?") + 1)));
  return parts.some(params => Array.from(params.keys()).some(key => credentialKey.test(key.trim().replace(/[-_]/g, ""))));
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const isText = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0 && value.length <= 4096;
const isSegment = (value: unknown): value is string => isText(value) && /^[a-zA-Z0-9._-]+$/.test(value) && value !== "." && value !== "..";

export const resourceSelfLink = (target: { apiVersion: string; plural: string; name: string; namespace?: string }): string => {
  const prefix = target.apiVersion.includes("/") ? `/apis/${target.apiVersion}` : `/api/${target.apiVersion}`;
  return `${prefix}${target.namespace ? `/namespaces/${encodeURIComponent(target.namespace)}` : ""}/${encodeURIComponent(target.plural)}/${encodeURIComponent(target.name)}`;
};

// Keep these routes in sync with the built-in resource menus in renderer.tsx.
const rbac = "rbac.authorization.k8s.io";
const resources = new Map<string, { group: string; plural: string; namespaced: boolean }>();
function register(group: string, namespaced: boolean, kinds: Record<string, string>) {
  for (const [kind, plural] of Object.entries(kinds)) resources.set(kind, { group, plural, namespaced });
}
register("", true, {
  Pod: "pods", ConfigMap: "configmaps", Secret: "secrets", Service: "services", Endpoints: "endpoints",
  PersistentVolumeClaim: "persistentvolumeclaims", ServiceAccount: "serviceaccounts",
  ResourceQuota: "resourcequotas", LimitRange: "limitranges",
});
register("", false, { Node: "nodes", Namespace: "namespaces", PersistentVolume: "persistentvolumes" });
register("apps", true, { Deployment: "deployments", DaemonSet: "daemonsets", StatefulSet: "statefulsets", ReplicaSet: "replicasets" });
register("batch", true, { Job: "jobs", CronJob: "cronjobs" });
register("discovery.k8s.io", true, { EndpointSlice: "endpointslices" });
register("networking.k8s.io", true, { Ingress: "ingresses", NetworkPolicy: "networkpolicies" });
register("storage.k8s.io", false, { StorageClass: "storageclasses" });
register(rbac, true, { Role: "roles", RoleBinding: "rolebindings" });
register(rbac, false, { ClusterRole: "clusterroles", ClusterRoleBinding: "clusterrolebindings" });
register("apiextensions.k8s.io", false, { CustomResourceDefinition: "customresourcedefinitions" });
register("autoscaling", true, { HorizontalPodAutoscaler: "horizontalpodautoscalers" });
register("policy", true, { PodDisruptionBudget: "poddisruptionbudgets" });
register("scheduling.k8s.io", false, { PriorityClass: "priorityclasses" });

const validResource = (target: Record<string, unknown>): boolean => {
  const { kind, apiVersion, namespace, name, selfLink } = target;
  if (!isText(kind) || !isText(apiVersion) || !isText(name) || !isText(selfLink)) return false;
  const route = resources.get(kind);
  if (!route || route.namespaced !== (namespace !== undefined)) return false;
  if (namespace !== undefined && !isSegment(namespace)) return false;
  const prefix = route.group ? route.group + "/" : "";
  if (!apiVersion.startsWith(prefix) || !/^v[1-9][0-9]*(?:(?:alpha|beta)[1-9][0-9]*)?$/.test(apiVersion.slice(prefix.length))) return false;
  if (!(route.group === rbac && /^[a-zA-Z0-9._:-]+$/.test(name) && name.includes(":")) && !isSegment(name)) return false;
  const expected = resourceSelfLink({ apiVersion, namespace, plural: route.plural, name });
  return selfLink === expected || (route.group === rbac && selfLink === expected.replace(/%3A/g, ":"));
};

const label = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;
export const validSearch = (ns: unknown, service: unknown): boolean =>
  isText(ns) && ns.length <= 63 && label.test(ns) &&
  isText(service) && service.length <= 251 && service.split(".").every(part => label.test(part));

export const isBookmark = (value: unknown): value is Bookmark => {
  if (!isRecord(value) || !isText(value.id) || !isText(value.name) || typeof value.pinned !== "boolean" || !isRecord(value.target)) return false;
  const target = value.target;
  if (target.type === "url") return isText(target.url) && isWebUrl(target.url);
  if (!isText(target.clusterId) || !isText(target.clusterName)) return false;
  if (target.type === "pod-search") return validSearch(target.namespace, target.serviceName);
  if (target.type === "list") return isSegment(target.listId);
  return target.type === "resource" && validResource(target);
};

export const decodeBookmarks = (data: unknown): Bookmark[] => {
  if (!isRecord(data) || data.schemaVersion !== 1 || !Array.isArray(data.bookmarks)) return [];
  const ids = new Set<string>();
  return data.bookmarks.filter((entry): entry is Bookmark => {
    if (!isBookmark(entry) || ids.has(entry.id)) return false;
    ids.add(entry.id);
    return true;
  });
};

export const describeTarget = ({ target }: Bookmark): string => {
  if (target.type === "url") return sensitiveUrl(target.url) ? new URL(target.url).origin + "/…" : target.url;
  if (target.type === "list") return `${target.clusterName}: ${target.listId}`;
  if (target.type === "pod-search") return `${target.clusterName} · Pods · ${target.namespace}/${target.serviceName}-*`;
  return `${target.clusterName}: ${target.kind} ${target.namespace ? `${target.namespace}/` : ""}${target.name}`;
};
