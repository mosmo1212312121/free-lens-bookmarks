import { resourceLists } from "./resource-lists";

const routes: Record<string, string> = {
  pods: "/pods",
  deployments: "/deployments",
  "config-maps": "/configmaps",
  secrets: "/secrets",
  services: "/services",
  nodes: "/nodes",
  namespaces: "/namespaces",
  "custom-resource-definitions": "/crd/definitions",
};

export const supportedLists = resourceLists.filter((list) => Object.hasOwn(routes, list.id));
export const listRoute = (id: string): string | undefined => Object.hasOwn(routes, id) ? routes[id] : undefined;
export const listTitle = (id: string): string => resourceLists.find((list) => list.id === id)?.title ?? id;