import { initializeApp, getApps } from "firebase/app";
import { getMessaging, getToken, isSupported, onMessage } from "firebase/messaging";
import api from "../api/axios";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

let messagingInstance = null;
let foregroundMessageListenerRegistered = false;

const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY;
const isFirebaseConfigured =
  Object.values(firebaseConfig).every(Boolean) && Boolean(vapidKey);

export const getFcmPermissionStatus = async () => {
  if (
    typeof window === "undefined" ||
    !("Notification" in window) ||
    !("serviceWorker" in navigator)
  ) {
    return "unsupported";
  }

  if (!isFirebaseConfigured) return "not-configured";
  if (!(await isSupported())) return "unsupported";
  return Notification.permission;
};

export const requestFcmPermission = () => {
  if (
    typeof window === "undefined" ||
    !("Notification" in window) ||
    !("serviceWorker" in navigator)
  ) {
    return Promise.resolve("unsupported");
  }

  if (!isFirebaseConfigured) return Promise.resolve("not-configured");
  if (Notification.permission !== "default") {
    return Promise.resolve(Notification.permission);
  }

  return Notification.requestPermission();
};

const getFirebaseMessaging = async () => {
  if (!(await isSupported())) return null;

  const app = getApps().length
    ? getApps()[0]
    : initializeApp(firebaseConfig);

  messagingInstance ||= getMessaging(app);
  return messagingInstance;
};

export const registerFcmDevice = async ({
  permission: grantedPermission,
  userId,
} = {}) => {
  const status = await getFcmPermissionStatus();
  if (status === "unsupported" || status === "not-configured") {
    if (status === "not-configured") {
      console.warn("FCM registration skipped: Firebase web configuration is incomplete.");
    }
    return null;
  }

  const messaging = await getFirebaseMessaging();
  if (!messaging) return null;

  const permission = grantedPermission || status;

  if (permission !== "granted") return null;

  const registration = await navigator.serviceWorker.register(
    "/firebase-messaging-sw.js",
  );

  const token = await getToken(messaging, {
    vapidKey,
    serviceWorkerRegistration: registration,
  });

  if (!token) {
    throw new Error("Firebase did not return a device registration token.");
  }

  await api.post("/profile/me/fcm-token", { token });
  localStorage.setItem("fcm-device-token", token);
  if (userId) localStorage.setItem("fcm-device-user-id", userId.toString());

  if (!foregroundMessageListenerRegistered) {
    onMessage(messaging, (payload) => {
      const notification = payload.notification || {};
      const title = notification.title || "Enamora";
      const body = notification.body || "You have a new message.";
      const data = payload.data || {};
      void navigator.serviceWorker.ready
        .then((serviceWorkerRegistration) =>
          serviceWorkerRegistration.showNotification(title, {
            body,
            icon: notification.icon || "/favicon.svg",
            data,
            tag: data.messageId ? `message-${data.messageId}` : undefined,
          }),
        )
        .catch((error) => {
          console.error("Failed to display foreground push notification:", error);
        });
      window.dispatchEvent(
        new CustomEvent("enamora-fcm-message", { detail: payload }),
      );
    });
    foregroundMessageListenerRegistered = true;
  }

  return token;
};

export const unregisterFcmDevice = async (accessToken) => {
  const token = localStorage.getItem("fcm-device-token");
  if (!token || !accessToken) return;

  await api.delete("/profile/me/fcm-token", {
      data: { token },
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  localStorage.removeItem("fcm-device-token");
  localStorage.removeItem("fcm-device-user-id");
};
