import { Common, Renderer } from "@freelensapp/extensions";
import React, { useEffect } from "react";
import { computed, reaction } from "mobx";
import { BookmarksClient, reportError } from "./client";
import { isBookmark, type Bookmark } from "./model";
import { newPodSearch, podPrefix } from "./pod-search";
import { listRoute } from "./catalog";
import { BookmarkEditor, BookmarksPage, newUrlBookmark } from "./ui";

class BookmarksRendererIpc extends Renderer.Ipc {}

export default class BookmarksExtension extends Renderer.LensExtension {
	readonly ipc = BookmarksRendererIpc.createInstance(this);
	readonly client = new BookmarksClient(this.ipc);
	private disposers: (() => void)[] = [];

	private searchFrame?: number;

	private cancelSearch = () => {
		if (this.searchFrame !== undefined) cancelAnimationFrame(this.searchFrame);
		this.searchFrame = undefined;
	};

	private openPending = async () => {
		const cluster = Renderer.Catalog.getActiveCluster();
		if (cluster?.status !== Common.Clusters.ClusterConnectionStatus.CONNECTED) return;
		const bookmark: unknown = await this.ipc.invoke("take-pending", cluster.id);
		if (!isBookmark(bookmark) || bookmark.target.type === "url" || bookmark.target.clusterId !== cluster.id) return;
		this.cancelSearch();
		if (bookmark.target.type === "resource") Renderer.Navigation.showDetails(bookmark.target.selfLink);
		else if (bookmark.target.type === "pod-search") {
			const { namespace, serviceName } = bookmark.target;
			Renderer.K8sApi.namespaceStore.selectSingle(namespace);
			// Native search uses substring matching. A literal star would hide the pods.
			const query = serviceName + "-";
			Renderer.Navigation.navigate(`/pods?search=${encodeURIComponent(query)}`);
			// SearchInputUrl restores previous text on mount. Reapply once after paint.
			const param = Renderer.Navigation.createPageParam({ name: "search", defaultValue: "" });
			const stillHere = () => Renderer.Catalog.getActiveCluster()?.id === cluster.id &&
				Renderer.Navigation.isActiveRoute("/pods") && Renderer.K8sApi.namespaceStore.hasContext(namespace);
			this.searchFrame = requestAnimationFrame(() => {
				this.searchFrame = requestAnimationFrame(() => {
					this.searchFrame = undefined;
					if (!stillHere() || param.get() === query) return;
					param.set(query);
					if (param.get() !== query) reportError(new Error(`Check the Pods filter. FreeLens restored a previous search. Enter ${query}`));
				});
			});
		} else {
			const route = listRoute(bookmark.target.listId);
			if (!route) throw new Error("This resource list is not supported in Freelens.");
			Renderer.Navigation.navigate(route);
		}
	};

	onActivate() {
		this.disposers.push(this.ipc.listen("changed", (_event, data: unknown) => this.client.receive(data)));
		void this.client.refresh();
	}

	onDeactivate() {
		this.cancelSearch();
		this.disposers.splice(0).forEach((dispose) => dispose());
		this.client.close();
	}

	globalPages = [{ id: "bookmarks", components: { Page: () => <Renderer.Component.SettingLayout contentGaps={false}><BookmarksPage client={this.client} /></Renderer.Component.SettingLayout> } }];
	clusterPages = [{ id: "cluster-bookmarks", components: { Page: () => <BookmarksPage client={this.client} /> } }];
	clusterPageMenus = [{ id: "bookmarks", title: "Bookmarks", target: { pageId: "cluster-bookmarks" }, components: { Icon: () => <Renderer.Component.Icon material="bookmarks" /> } }];
	commands = [
		{ id: "freelens-bookmarks-open", title: "Bookmarks: Open", action: () => { void this.navigate(Renderer.Catalog.getActiveCluster() ? "cluster-bookmarks" : "bookmarks").catch(reportError); } },
		{ id: "freelens-bookmarks-add-url", title: "Bookmarks: Add URL", action: () => this.client.edit(newUrlBookmark()) },
	];
	topBarItems = [{ components: { Item: () => <>
		<Renderer.Component.Button aria-label="Open bookmarks" title="Bookmarks" onClick={() => { void this.navigate("bookmarks").catch(reportError); }}>Bookmarks</Renderer.Component.Button>
		<BookmarkEditor client={this.client} />
	</> } }];

	kubeObjectMenuItems = [
		Renderer.K8sApi.Deployment, Renderer.K8sApi.DaemonSet,
		Renderer.K8sApi.StatefulSet, Renderer.K8sApi.ReplicaSet, Renderer.K8sApi.Job,
		Renderer.K8sApi.CronJob, Renderer.K8sApi.ConfigMap, Renderer.K8sApi.Secret,
		Renderer.K8sApi.Service, Renderer.K8sApi.Endpoints, Renderer.K8sApi.EndpointSlice,
		Renderer.K8sApi.Ingress, Renderer.K8sApi.NetworkPolicy, Renderer.K8sApi.Node,
		Renderer.K8sApi.Namespace, Renderer.K8sApi.PersistentVolume, Renderer.K8sApi.PersistentVolumeClaim,
		Renderer.K8sApi.StorageClass, Renderer.K8sApi.ServiceAccount, Renderer.K8sApi.Role,
		Renderer.K8sApi.ClusterRole, Renderer.K8sApi.RoleBinding, Renderer.K8sApi.ClusterRoleBinding,
		Renderer.K8sApi.CustomResourceDefinition, Renderer.K8sApi.HorizontalPodAutoscaler,
		Renderer.K8sApi.PodDisruptionBudget, Renderer.K8sApi.PriorityClass,
		Renderer.K8sApi.ResourceQuota, Renderer.K8sApi.LimitRange,
	].map((model) => Renderer.K8sApi.menuItemFor<Renderer.K8sApi.KubeObject>(model, {
		MenuItem: ({ object, toolbar }) => {
			if (toolbar) return null;
			const onClick = () => {
				const cluster = Renderer.Catalog.getActiveCluster();
				if (!cluster) return reportError(new Error("No active cluster."));
				const bookmark: Bookmark = { id: crypto.randomUUID(), name: `${cluster.name}: ${object.kind} ${object.getNs() ? `${object.getNs()}/` : ""}${object.getName()}`, pinned: false, target: {
					type: "resource", clusterId: cluster.id, clusterName: cluster.name, kind: object.kind,
					apiVersion: object.apiVersion, name: object.getName(), namespace: object.getNs(), selfLink: object.selfLink,
				} };
				this.client.edit(bookmark);
			};
			return <Renderer.Component.MenuItem icon="bookmark" onClick={onClick}>Bookmark...</Renderer.Component.MenuItem>;
		},
	})).concat(Renderer.K8sApi.menuItemFor<Renderer.K8sApi.KubeObject>(Renderer.K8sApi.Pod, {
		MenuItem: ({ object, toolbar }) => {
			if (toolbar) return null;
			const add = () => {
				const cluster = Renderer.Catalog.getActiveCluster();
				if (!cluster) return reportError(new Error("No active cluster."));
				const service = podPrefix(object.getName(), object.getOwnerRefs(), object.metadata.labels?.["pod-template-hash"]);
				this.client.edit(newPodSearch(cluster, object.getNs(), service));
			};
			return <Renderer.Component.MenuItem icon="search" onClick={add}>Add Pod Search Bookmark</Renderer.Component.MenuItem>;
		},
	}));

	clusterFrameComponents = [{
		id: "bookmarks-navigation-bridge",
		shouldRender: computed(() => true),
		Component: () => {
			useEffect(() => {
				const run = () => { void this.openPending().catch(reportError); };
				const disposeMessage = this.ipc.listen("open-pending", run);
				const disposeCluster = reaction(() => Renderer.Catalog.getActiveCluster()?.status, run, { fireImmediately: true });
				return () => { disposeMessage(); disposeCluster(); };
			}, []);
			return <BookmarkEditor client={this.client} />;
		},
	}];
}