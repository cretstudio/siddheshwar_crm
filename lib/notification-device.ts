import { getApp, getApps, initializeApp } from "firebase/app";
import {
  deleteToken,
  getMessaging,
  getToken,
  isSupported,
  onMessage,
  type Messaging,
} from "firebase/messaging";

const INSTALLATION_ID_KEY = "ln-notification-installation-id";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export const firebaseMessagingConfigured = Boolean(
  firebaseConfig.apiKey &&
    firebaseConfig.projectId &&
    firebaseConfig.messagingSenderId &&
    firebaseConfig.appId &&
    process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY,
);

export function getNotificationInstallationId() {
  const stored = window.localStorage.getItem(INSTALLATION_ID_KEY)?.trim();
  if (stored && stored.length >= 8) return stored;

  const installationId =
    typeof window.crypto?.randomUUID === "function"
      ? window.crypto.randomUUID()
      : `web-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  window.localStorage.setItem(INSTALLATION_ID_KEY, installationId);
  return installationId;
}

export function getBrowserPermissionStatus() {
  if (!("Notification" in window)) return "NOT_DETERMINED" as const;
  if (Notification.permission === "granted") return "GRANTED" as const;
  if (Notification.permission === "denied") return "DENIED" as const;
  return "NOT_DETERMINED" as const;
}

async function getFirebaseMessaging(): Promise<Messaging> {
  if (!firebaseMessagingConfigured) {
    throw new Error("Firebase Messaging is not configured for this Website.");
  }
  if (!(await isSupported())) {
    throw new Error("Push notifications are not supported in this browser.");
  }

  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  return getMessaging(app);
}

export async function waitForActiveServiceWorker(
  serviceWorker: Pick<ServiceWorkerContainer, "register" | "ready"> =
    navigator.serviceWorker,
  timeoutMs = 15_000,
) {
  const registration = await serviceWorker.register(
    "/firebase-messaging-sw.js",
  );

  if (registration.active) return registration;

  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      serviceWorker.ready,
      new Promise<never>((_, reject) => {
        timeout = setTimeout(() => {
          reject(
            new Error(
              "Notification service worker did not become active. Please reload and try again.",
            ),
          );
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}

export async function getBrowserFcmToken() {
  const messaging = await getFirebaseMessaging();
  const registration = await waitForActiveServiceWorker();
  const token = await getToken(messaging, {
    vapidKey: process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY,
    serviceWorkerRegistration: registration,
  });
  if (!token) throw new Error("Firebase did not return a notification token.");
  return token;
}

export async function removeBrowserFcmToken() {
  if (!firebaseMessagingConfigured || !(await isSupported())) return;
  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  await deleteToken(getMessaging(app));
}

export type ForegroundNotification = {
  id?: string | null;
  title: string;
  body?: string;
  imageUrl?: string | null;
  url?: string | null;
  data?: Record<string, string> | null;
};

export async function subscribeForegroundMessages(
  onNotification: (notification: ForegroundNotification) => void,
): Promise<() => void> {
  if (!firebaseMessagingConfigured || !(await isSupported())) {
    return () => undefined;
  }

  const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
  const messaging = getMessaging(app);
  return onMessage(messaging, (payload) => {
    const data = payload.data as Record<string, string> | undefined;
    const notification = payload.notification;
    onNotification({
      id: payload.messageId || null,
      title: notification?.title || data?.title || "New notification",
      body: notification?.body || data?.body || undefined,
      imageUrl: notification?.image || data?.imageUrl || null,
      url: data?.url || null,
      data: data || null,
    });
  });
}
