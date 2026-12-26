importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyC8P9pCQwSzRE_PPSZl26UGKkQE-xtlJ7I",
  authDomain: "enamora-fcm.firebaseapp.com",
  projectId: "enamora-fcm",
  storageBucket: "enamora-fcm.firebasestorage.app",
  messagingSenderId: "906485977087",
  appId: "1:906485977087:web:1932752be883ed0de121ca",
});

const messaging = firebase.messaging();

messaging.onBackgroundMessage((payload) => {
  const notification = payload.notification || {};
  const title = notification.title || "Enamora";
  const options = {
    body: notification.body || "You have a new notification.",
    icon: "/favicon.svg",
    data: payload.data || {},
  };

  return self.registration.showNotification(title, options);
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const chatId = event.notification.data?.chatId;
  const targetUrl = chatId ? `/chat/${chatId}` : "/notifications";

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const existing = windows.find((windowClient) =>
        windowClient.url.includes(location.origin),
      );

      if (existing) {
        existing.navigate(targetUrl);
        return existing.focus();
      }

      return clients.openWindow(targetUrl);
    }),
  );
});
