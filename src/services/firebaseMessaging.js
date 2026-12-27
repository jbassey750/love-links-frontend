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

const getFirebaseMessaging = async () => {
  if (!(await isSupported())) return null;

  const app = getApps().length
    ? getApps()[0]
    : initializeApp(firebaseConfig);

  messagingInstance ||= getMessaging(app);
  return messagingInstance;
};

export const registerFcmDevice = async () => {
  if (!("Notification" in window) || !("serviceWorker" in navigator)) {
    return null;
  }

  const messaging = await getFirebaseMessaging();
  if (!messaging) return null;

  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY;
  if (!vapidKey) {
    console.warn("FCM registration skipped: VITE_FIREBASE_VAPID_KEY is not configured.");
    return null;
  }

  const permission =
    Notification.permission === "default"
      ? await Notification.requestPermission()
      : Notification.permission;

  if (permission !== "granted") return null;

  const registration = await navigator.serviceWorker.register(
    "/firebase-messaging-sw.js",
  );

  const token = await getToken(messaging, {
    vapidKey,
    serviceWorkerRegistration: registration,
  });

  if (!token) return null;

  await api.post("/profile/me/fcm-token", { token });
  localStorage.setItem("fcm-device-token", token);

  if (!foregroundMessageListenerRegistered) {
    onMessage(messaging, (payload) => {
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

  try {
    await api.delete("/profile/me/fcm-token", {
      data: { token },
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  } finally {
    localStorage.removeItem("fcm-device-token");
  }
};
