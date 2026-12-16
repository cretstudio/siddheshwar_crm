"use client";

import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/use-auth";
import { apiCall } from "@/hooks/use-api";
import { useToast } from "@/hooks/use-toast";
import { apiFetch } from "@/lib/api-client";
import { API_ROUTES } from "@/lib/api-routes";
import { createCountRefresher, createSharedAdminEvents } from "@/lib/admin-events";
import { getAuthUserType } from "@/lib/store/auth-slice";
import { normalizeNeedsActionCounts, type NeedsActionCounts } from "@/lib/needs-action-counts";
import {
  mergeUnreadNotifications, reconcileUnreadNotifications, normalizeAdminNotificationList,
  normalizeUnreadNotificationCount, type AdminNotificationItem,
} from "@/lib/notification-center";

const adminEvents = createSharedAdminEvents({
  open: (signal) => apiFetch(API_ROUTES.notifications.adminEvents, {
    signal, headers: { Accept: "text/event-stream" }, cache: "no-store",
  }, { streaming: true }),
  online: () => navigator.onLine,
  connectivity: (callback) => {
    window.addEventListener("online", callback);
    window.addEventListener("offline", callback);
    return () => {
      window.removeEventListener("online", callback);
      window.removeEventListener("offline", callback);
    };
  },
  // apiFetch already attempted the shared token refresh and retried once.
  unauthorized: () => window.dispatchEvent(new Event("ln:auth-session-invalid")),
  forbidden: () => window.dispatchEvent(new Event("ln:admin-events-forbidden")),
});

type NotificationCenterContextValue = {
  items: AdminNotificationItem[];
  unreadCount: number;
  needsActionCounts: NeedsActionCounts | null;
  loading: boolean;
  loadUnreadNotifications: () => Promise<void>;
  refreshUnreadCount: () => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
};

const NotificationCenterContext = createContext<NotificationCenterContextValue | null>(null);

export function NotificationCenterProvider({ children }: { children: ReactNode }) {
  const { user, status } = useAuth();
  const userType = getAuthUserType(user)?.replace(/[\s_-]/g, "").toLowerCase();
  const account = status === "authenticated" && (userType === "admin" || userType === "superadmin")
    ? `${user!.id}:${userType}` : "";
  // Account changes also discard the previous account's list and badge state.
  return <NotificationCenterSession key={account} account={account}>{children}</NotificationCenterSession>;
}

function NotificationCenterSession({ children, account }: { children: ReactNode; account: string }) {
  const { toast } = useToast();
  const router = useRouter();
  const [items, setItems] = useState<AdminNotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [needsActionCounts, setNeedsActionCounts] = useState<NeedsActionCounts | null>(null);
  const [loading, setLoading] = useState(false);
  const refreshers = useRef<{ notifications: { request: () => void }; needsAction: { request: () => void } } | null>(null);
  const generation = useRef(0);
  const listRequest = useRef(0);
  const revision = useRef(0);
  const readAllRevision = useRef(0);
  const changes = useRef(new Map<string, { revision: number; item: AdminNotificationItem | null }>());
  const announced = useRef(new Set<string>());
  const recordChange = useCallback((id: string, item: AdminNotificationItem | null) => {
    changes.current.delete(id);
    changes.current.set(id, { revision: ++revision.current, item });
    while (changes.current.size > 512) changes.current.delete(changes.current.keys().next().value!);
  }, []);

  useEffect(() => {
    const activeGeneration = ++generation.current;
    if (!account) return;
    const requests = new AbortController();
    const loadCount = async (path: string) => {
      const response = await apiFetch(path, { cache: "no-store", signal: requests.signal });
      if (!response.ok) throw new Error(`Count request failed: ${response.status}`);
      return response.json();
    };
    const notifications = createCountRefresher(async () => {
      return normalizeUnreadNotificationCount(await loadCount(API_ROUTES.notifications.adminUnreadCount));
    }, setUnreadCount);
    const needsAction = createCountRefresher(async () => {
      return normalizeNeedsActionCounts(await loadCount(API_ROUTES.admin.needsActionCount));
    }, setNeedsActionCounts);
    refreshers.current = { notifications, needsAction };
    // Preserve initial loading, including when the stream is unavailable.
    notifications.request();
    needsAction.request();
    const forbidden = () => router.replace("/admin/access-denied");
    window.addEventListener("ln:admin-events-forbidden", forbidden);
    const unsubscribe = adminEvents.subscribe(account, (event) => {
      if (generation.current !== activeGeneration) return;
      for (const count of event.counts) refreshers.current?.[count].request();
      if (event.reason !== "notification.created" || !event.notification) return;
      const normalized = normalizeAdminNotificationList({ notifications: [event.notification] })[0];
      if (!normalized) return;
      // A delayed duplicate creation must not resurrect a locally read item.
      if (changes.current.get(normalized.id)?.item === null) return;
      const item = { ...normalized, source: event.notification };
      recordChange(item.id, item);
      setItems((current) => mergeUnreadNotifications(current, [item]));
      if (!announced.current.has(item.id) && item.source.isRead !== true && item.source.readStatus !== "READ") {
        announced.current.add(item.id);
        while (announced.current.size > 512) announced.current.delete(announced.current.values().next().value!);
        toast({ title: item.title, description: item.body || undefined });
      }
    });
    return () => {
      generation.current++;
      requests.abort();
      notifications.dispose();
      needsAction.dispose();
      refreshers.current = null;
      unsubscribe();
      window.removeEventListener("ln:admin-events-forbidden", forbidden);
    };
  }, [account, recordChange, router, toast]);

  const refreshUnreadCount = useCallback(async () => {
    refreshers.current?.notifications.request();
  }, []);

  const loadUnreadNotifications = useCallback(async () => {
    if (!account) return;
    const activeGeneration = generation.current;
    const request = ++listRequest.current;
    const started = revision.current;
    setLoading(true);
    const query = new URLSearchParams({ page: "1", itemPerPage: "10", readStatus: "UNREAD", sortBy: "new_to_old" });
    const response = await apiCall<unknown>(`${API_ROUTES.notifications.adminList}?${query}`);
    if (activeGeneration !== generation.current || request !== listRequest.current) return;
    setLoading(false);
    if (response.error) {
      toast({ title: "Unable to load notifications", description: response.error, variant: "destructive" });
      return;
    }
    // Overlay mutations received during the request so stale list responses
    // cannot erase a new notification or resurrect a locally read notification.
    if (revision.current - started > 512) return;
    setItems(reconcileUnreadNotifications(
      normalizeAdminNotificationList(response.data), changes.current,
      started, readAllRevision.current,
    ));
  }, [account, toast]);

  const markAsRead = useCallback(async (id: string) => {
    if (!account) return;
    const activeGeneration = generation.current;
    const response = await apiCall<unknown>(API_ROUTES.notifications.adminMarkRead(id), { method: "PATCH" });
    if (activeGeneration !== generation.current) return;
    if (response.error) {
      toast({ title: "Unable to mark notification as read", description: response.error, variant: "destructive" });
      return;
    }
    recordChange(id, null);
    setItems((current) => current.filter((item) => item.id !== id));
    void refreshUnreadCount();
  }, [account, recordChange, refreshUnreadCount, toast]);

  const markAllAsRead = useCallback(async () => {
    if (!account) return;
    const activeGeneration = generation.current;
    const response = await apiCall<unknown>(API_ROUTES.notifications.adminReadAll, { method: "PATCH" });
    if (activeGeneration !== generation.current) return;
    if (response.error) {
      toast({ title: "Unable to mark notifications as read", description: response.error, variant: "destructive" });
      return;
    }
    readAllRevision.current = ++revision.current;
    setItems([]);
    void refreshUnreadCount();
  }, [account, refreshUnreadCount, toast]);

  const value = useMemo(() => ({
    items, unreadCount, needsActionCounts, loading, loadUnreadNotifications,
    refreshUnreadCount, markAsRead, markAllAsRead,
  }), [items, unreadCount, needsActionCounts, loading, loadUnreadNotifications, refreshUnreadCount, markAsRead, markAllAsRead]);

  return <NotificationCenterContext.Provider value={value}>{children}</NotificationCenterContext.Provider>;
}

export function useNotificationCenter() {
  const context = useContext(NotificationCenterContext);
  if (!context) throw new Error("useNotificationCenter must be used inside NotificationCenterProvider");
  return context;
}
