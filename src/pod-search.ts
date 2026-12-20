import type { Bookmark } from "./model";

type Owner = { kind: string; name: string; controller?: boolean };

// The search term must match the Pod's name, even when Service labels differ.
export function podPrefix(name: string, owners: Owner[], hash?: string): string {
  const owner = owners.find(ref => ref.controller);
  if (owner && name.startsWith(owner.name + "-")) {
    if (owner.kind === "ReplicaSet") {
      if (hash && owner.name.endsWith("-" + hash)) return owner.name.slice(0, -hash.length - 1);
      if (!hash) return owner.name.replace(/-[a-z0-9]{8,10}$/, "");
    }
    return owner.name;
  }
  // A Pod without a controller may still have a generated suffix.
  const base = name.slice(0, Math.max(0, name.lastIndexOf("-")));
  if (hash && base.endsWith("-" + hash)) return base.slice(0, -hash.length - 1);
  return /-[a-z0-9]{8,10}-[a-z0-9]{5}$/.test(name) ? base.slice(0, base.lastIndexOf("-")) : base;
}

export function newPodSearch(cluster: {id: string; name: string}, namespace = "", serviceName = ""): Bookmark {
  return {
    id: crypto.randomUUID(), pinned: false, name: serviceName,
    target: {type: "pod-search", clusterId: cluster.id, clusterName: cluster.name, namespace, serviceName},
  };
}
