"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BellOff,
  BellRing,
  Loader2,
  RefreshCw,
  Smartphone,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { apiFetch } from "@/lib/api-client";
import { API_ROUTES } from "@/lib/api-routes";
import {
  firebaseMessagingConfigured,
  getBrowserFcmToken,
  getBrowserPermissionStatus,
  getNotificationInstallationId,
  removeBrowserFcmToken,
} from "@/lib/notification-device";

type PermissionStatus = "GRANTED" | "DENIED" | "NOT_DETERMINED";

type NotificationDevice = {
  id: string;
  installationId: string;
  platform: "WEB" | "ANDROID" | "IOS";
  permissionStatus: PermissionStatus;
  appVersion?: string | null;
  deviceModel?: string | null;
  lastSeenAt: string;
  isActive: boolean;
};

// Keep the last successful registration state available between visits.
const DEVICE_STATUS_CACHE_PREFIX = "laxmi-narayana:notification-device:";

const readCachedDevice = (id: string): NotificationDevice | null => {
  if (!id) return null;
  try {
    const cached = window.localStorage.getItem(
      `${DEVICE_STATUS_CACHE_PREFIX}${id}`,
    );
    return cached ? (JSON.parse(cached) as NotificationDevice) : null;
  } catch {
    return null;
  }
};

const writeCachedDevice = (id: string, value: NotificationDevice | null) => {
  if (!id) return;
  try {
    if (value) {
      window.localStorage.setItem(
        `${DEVICE_STATUS_CACHE_PREFIX}${id}`,
        JSON.stringify(value),
      );
    } else {
      window.localStorage.removeItem(`${DEVICE_STATUS_CACHE_PREFIX}${id}`);
    }
  } catch {
    // Storage can be unavailable in private mode; the card still works without it.
  }
};

const getDeviceModel = () => {
  const ua = navigator.userAgent;
  let browser = "Browser";
  const edgeMatch = /Edg\/(\d+)/.exec(ua);
  const firefoxMatch = /Firefox\/(\d+)/.exec(ua);
  const chromeMatch = /Chrome\/(\d+)/.exec(ua);
  const operaMatch = /OPR\/(\d+)/.exec(ua);
  const safariMatch = /Version\/(\d+).*Safari/.exec(ua);
  if (edgeMatch) browser = `Edge ${edgeMatch[1]}`;
  else if (firefoxMatch) browser = `Firefox ${firefoxMatch[1]}`;
  else if (operaMatch) browser = `Opera ${operaMatch[1]}`;
  else if (chromeMatch) browser = `Chrome ${chromeMatch[1]}`;
  else if (safariMatch) browser = `Safari ${safariMatch[1]}`;
  let os = "Unknown";
  if (/Windows/.test(ua)) os = "Windows";
  else if (/Android/.test(ua)) os = "Android";
  else if (/iPhone|iPad|iPod/.test(ua)) os = "iOS";
  else if (/Mac OS X/.test(ua)) os = "macOS";
  else if (/Linux/.test(ua)) os = "Linux";
  return `${browser} on ${os}`;
};

export function NotificationDeviceCard() {
  const { toast } = useToast();
  const [installationId, setInstallationId] = useState("");
  const [device, setDevice] = useState<NotificationDevice | null>(null);
  const [browserPermission, setBrowserPermission] =
    useState<PermissionStatus>("NOT_DETERMINED");
  const [busy, setBusy] = useState<"register" | "sync" | "remove" | null>(null);

  // Single place that updates the card, so the browser cache stays in sync.
  const applyDevice = useCallback(
    (id: string, value: NotificationDevice | null) => {
      setDevice(value);
      writeCachedDevice(id, value);
    },
    [],
  );

  useEffect(() => {
    const id = getNotificationInstallationId();
    setInstallationId(id);
    setBrowserPermission(getBrowserPermissionStatus());
    setDevice(readCachedDevice(id));
  }, []);

  const refreshDeviceAfterFirebaseFailure = async (
    installationIdToSync: string,
  ): Promise<NotificationDevice | null> => {
    try {
      const response = await apiFetch(
        `${API_ROUTES.notifications.base}/devices/${encodeURIComponent(installationIdToSync)}`,
      );
      if (!response.ok) return null;
      const data = await response.json().catch(() => ({}));
      const refreshed = (data?.data || data) as NotificationDevice;
      applyDevice(installationIdToSync, refreshed);
      return refreshed;
    } catch {
      return null;
    }
  };

  const registerDevice = async () => {
    if (!installationId) return;
    setBusy("register");
    try {
      if (!("Notification" in window)) {
        throw new Error("Notifications are not supported in this browser.");
      }
      const permission = await Notification.requestPermission();
      setBrowserPermission(getBrowserPermissionStatus());
      if (permission !== "granted") {
        throw new Error("Browser notification permission was not granted.");
      }
      const fcmToken = await getBrowserFcmToken();
      const response = await apiFetch(`${API_ROUTES.notifications.base}/devices/register`, {
        method: "POST",
        body: JSON.stringify({
          installationId,
          fcmToken,
          platform: "WEB",
          permissionStatus: "GRANTED",
          appVersion: process.env.NEXT_PUBLIC_APP_VERSION || "1.0.0",
          deviceModel: getDeviceModel(),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 502) {
        await refreshDeviceAfterFirebaseFailure(installationId);
        toast({
          title: "Browser registered but not fully enabled",
          description:
            data?.message ||
            "The device was saved, but Firebase topic synchronization failed. Push delivery may be unavailable for this browser.",
          variant: "destructive",
        });
        return;
      }
      if (!response.ok) {
        throw new Error(
          data?.message || data?.error || "Unable to register device",
        );
      }
      applyDevice(installationId, (data?.data || data) as NotificationDevice);
      toast({
        title: "Browser notifications enabled",
        description: "This installation is registered for push notifications.",
      });
    } catch (error) {
      toast({
        title: "Unable to enable notifications",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setBusy(null);
    }
  };

  const syncPermission = async () => {
    if (!installationId || !device) return;
    setBusy("sync");
    try {
      const permissionStatus = getBrowserPermissionStatus();
      setBrowserPermission(permissionStatus);
      const fcmToken =
        permissionStatus === "GRANTED" ? await getBrowserFcmToken() : undefined;
      const response = await apiFetch(
        `${API_ROUTES.notifications.base}/devices/${encodeURIComponent(installationId)}/permission`,
        {
          method: "PATCH",
          body: JSON.stringify({
            permissionStatus,
            ...(fcmToken ? { fcmToken } : {}),
          }),
        },
      );
      const data = await response.json().catch(() => ({}));
      if (response.status === 502) {
        await refreshDeviceAfterFirebaseFailure(installationId);
        toast({
          title: "Permission saved, push sync incomplete",
          description:
            data?.message ||
            "The permission was saved, but Firebase topic synchronization failed.",
          variant: "destructive",
        });
        return;
      }
      if (!response.ok) {
        throw new Error(
          data?.message || data?.error || "Unable to sync permission",
        );
      }
      applyDevice(installationId, (data?.data || data) as NotificationDevice);
      toast({ title: "Notification permission synchronized" });
    } catch (error) {
      toast({
        title: "Unable to sync permission",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setBusy(null);
    }
  };

  const unregisterDevice = async () => {
    if (!installationId) return;
    setBusy("remove");
    try {
      const response = await apiFetch(
        `${API_ROUTES.notifications.base}/devices/${encodeURIComponent(installationId)}`,
        { method: "DELETE" },
      );
      const data = await response.json().catch(() => ({}));
      if (response.status === 502) {
        const stillRegistered = await refreshDeviceAfterFirebaseFailure(
          installationId,
        );
        if (!stillRegistered) {
          await removeBrowserFcmToken().catch(() => undefined);
          toast({ title: "Browser notification device removed" });
        } else {
          toast({
            title: "Could not fully remove the device",
            description:
              data?.message ||
              "The device is still registered; Firebase unsubscribe failed.",
            variant: "destructive",
          });
        }
        return;
      }
      if (!response.ok) {
        throw new Error(
          data?.message || data?.error || "Unable to unregister device",
        );
      }
      await removeBrowserFcmToken().catch(() => undefined);
      applyDevice(installationId, null);
      toast({ title: "Browser notification device removed" });
    } catch (error) {
      toast({
        title: "Unable to remove notification device",
        description:
          error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card className="max-w-3xl">
      <CardHeader className="gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <Smartphone className="h-5 w-5" /> Browser push notifications
          </CardTitle>
          <CardDescription>
            Receive important admin alerts on this browser.
          </CardDescription>
        </div>
        <Badge
          variant="outline"
          className={
            device?.isActive && device.permissionStatus === "GRANTED"
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-slate-200 bg-slate-50 text-slate-600"
          }
        >
          {device?.isActive
            ? device.permissionStatus.replaceAll("_", " ")
            : "Not enabled"}
        </Badge>
      </CardHeader>
      <CardContent className="space-y-4">
        {!firebaseMessagingConfigured && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
            Add the public Firebase Web configuration and VAPID key from
            <span className="font-medium"> .env.example</span> to enable browser
            registration.
          </div>
        )}
        <p className="text-sm text-muted-foreground">
          Browser permission: <span className="font-medium text-foreground">
            {browserPermission.replaceAll("_", " ")}
          </span>
        </p>
        <div className="flex flex-wrap gap-2">
          {!device?.isActive ? (
            <Button
              onClick={() => void registerDevice()}
              disabled={!firebaseMessagingConfigured || Boolean(busy)}
            >
              {busy === "register" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <BellRing className="h-4 w-4" />
              )}
              Enable notifications
            </Button>
          ) : (
            <>
              <Button
                variant="outline"
                onClick={() => void syncPermission()}
                disabled={!firebaseMessagingConfigured || Boolean(busy)}
              >
                {busy === "sync" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCw className="h-4 w-4" />
                )}
                Sync permission
              </Button>
              <Button
                variant="outline"
                className="text-destructive"
                onClick={() => void unregisterDevice()}
                disabled={Boolean(busy)}
              >
                {busy === "remove" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <BellOff className="h-4 w-4" />
                )}
                Disable notifications
              </Button>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
