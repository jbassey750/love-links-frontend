import { useCallback, useEffect, useRef, useState } from "react";
import axios from "../api/axios";
import { io } from "socket.io-client";
import { NotificationContext } from "./NotificationContext";
import FcmPermissionDialog from "../components/FcmPermissionDialog";
import {
  getFcmPermissionStatus,
  registerFcmDevice,
  requestFcmPermission,
  unregisterFcmDevice,
} from "../services/firebaseMessaging";

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:5000/api"
).trim().replace(/\/$/, "");

const getTokenUserId = (token) => {
  if (!token) return null;

  try {
    const payload = JSON.parse(
      atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")),
    );
    return payload?.id || payload?._id || payload?.userId || null;
  } catch (error) {
    console.error("Failed to parse authenticated user from token:", error);
    return null;
  }
};

const getNotificationId = (notification) =>
  notification?._id?.toString?.() || notification?.id?.toString?.() || null;

const getMessageId = (message) =>
  message?._id?.toString?.() || message?.id?.toString?.() || null;

const CHAT_EVENT_TYPES = new Set([
  "new-message",
  "fake-account-message",
  "message-seen",
  "message-edited",
  "message-deleted",
  "chat-read",
  "unread-conversation-count",
  "chat-deactivated",
  "user-status-changed",
]);

export const NotificationProvider = ({ children }) => {
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadConversationCount, setUnreadConversationCount] = useState(0);
  const [notifications, setNotifications] = useState([]);
  const [latestNotification, setLatestNotification] = useState(null);
  const [latestMessage, setLatestMessage] = useState(null);
  const [messageEvents, setMessageEvents] = useState([]);
  const [messageEventVersion, setMessageEventVersion] = useState(0);
  const [messageSeenEvents, setMessageSeenEvents] = useState([]);
  const [userStatusEvents, setUserStatusEvents] = useState([]);
  const [connectionStatus, setConnectionStatus] = useState("disconnected");
  const [realtimeReconnectVersion, setRealtimeReconnectVersion] = useState(0);
  const [token, setToken] = useState(() => localStorage.getItem("token"));
  const [fcmPrompt, setFcmPrompt] = useState(null);
  const [fcmRegistrationError, setFcmRegistrationError] = useState("");
  const [isRegisteringFcm, setIsRegisteringFcm] = useState(false);

  const socketRef = useRef(null);
  const previousAuthTokenRef = useRef(token);
  const dismissedFcmPromptUserRef = useRef(null);
  const fcmSyncPromiseRef = useRef(Promise.resolve());
  const lastEventIdRef = useRef(null);
  const notificationIdsRef = useRef(new Set());
  const messageIdsRef = useRef(new Set());
  const seenMessageIdsRef = useRef(new Set());
  const notificationEventVersionRef = useRef(0);
  const messageEventVersionRef = useRef(0);
  const unreadConversationCountRequestVersionRef = useRef(0);
  const userStatusEventVersionRef = useRef(0);
  const hadConnectionRef = useRef(false);
  const notificationsRef = useRef(notifications);
  const loadedUserIdRef = useRef(null);
  const updateUnreadConversationCount = useCallback((value) => {
    unreadConversationCountRequestVersionRef.current += 1;
    setUnreadConversationCount(value);
  }, []);

  useEffect(() => {
    notificationsRef.current = notifications;
  }, [notifications]);

  useEffect(() => {
    const previousToken = previousAuthTokenRef.current;
    const previousUserId = getTokenUserId(previousToken)?.toString() || null;
    const currentUserId = getTokenUserId(token)?.toString() || null;
    previousAuthTokenRef.current = token;

    const syncPushDevice = async () => {
      if (
        previousToken &&
        previousUserId &&
        previousUserId !== currentUserId &&
        localStorage.getItem("fcm-device-token")
      ) {
        try {
          await unregisterFcmDevice(previousToken);
        } catch (error) {
          console.error("Failed to unregister previous push device:", error);
        }
      }

      if (!token || !currentUserId) {
        setFcmPrompt(null);
        setFcmRegistrationError("");
        return;
      }

      const permission = await getFcmPermissionStatus();
      if (permission === "unsupported" || permission === "not-configured") {
        if (permission === "not-configured") {
          console.warn("Push notifications are unavailable: Firebase web configuration is incomplete.");
        }
        setFcmPrompt(null);
        return;
      }

      if (permission === "granted") {
        try {
          const registeredToken = await registerFcmDevice({
            userId: currentUserId,
          });
          if (registeredToken) {
            setFcmRegistrationError("");
            setFcmPrompt(null);
          } else {
            setFcmPrompt("granted");
          }
        } catch (error) {
          console.error("Failed to register push notification device:", error);
          setFcmRegistrationError(
            "Device registration failed. Check your connection and try again.",
          );
          setFcmPrompt("granted");
        }
        return;
      }

      if (dismissedFcmPromptUserRef.current !== currentUserId) {
        setFcmPrompt(permission);
        setFcmRegistrationError("");
      }
    };

    fcmSyncPromiseRef.current = fcmSyncPromiseRef.current
      .catch((error) => {
        console.error("Previous push-device synchronization failed:", error);
      })
      .then(syncPushDevice)
      .catch((error) => {
        console.error("Failed to initialize push notifications:", error);
        setFcmRegistrationError(
          "Push notification setup failed. Please try again.",
        );
        if (currentUserId) setFcmPrompt("granted");
      });
  }, [token]);

  const enableFcmNotifications = async () => {
    const userId = getTokenUserId(token)?.toString();
    if (!userId) return;

    setIsRegisteringFcm(true);
    setFcmRegistrationError("");
    try {
      const permission = await requestFcmPermission();
      if (permission !== "granted") {
        setFcmPrompt(permission);
        return;
      }

      const registeredToken = await registerFcmDevice({
        permission,
        userId,
      });
      if (registeredToken) {
        dismissedFcmPromptUserRef.current = null;
        setFcmPrompt(null);
        return;
      }

      const currentPermission = await getFcmPermissionStatus();
      setFcmPrompt(currentPermission);
    } catch (error) {
      console.error("Failed to enable push notifications:", error);
      setFcmRegistrationError(
        error.response?.data?.message ||
          "Could not register this device. Please try again.",
      );
      setFcmPrompt(
        (await getFcmPermissionStatus()) === "denied" ? "denied" : "granted",
      );
    } finally {
      setIsRegisteringFcm(false);
    }
  };

  const dismissFcmPrompt = () => {
    dismissedFcmPromptUserRef.current = getTokenUserId(token)?.toString() || null;
    setFcmPrompt(null);
  };

  useEffect(() => {
    const handleStorage = (event) => {
      if (event.key === "token") setToken(event.newValue);
    };
    const handleTokenChange = () => setToken(localStorage.getItem("token"));
    window.addEventListener("storage", handleStorage);
    window.addEventListener("auth-token-changed", handleTokenChange);
    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("auth-token-changed", handleTokenChange);
    };
  }, []);

  const refreshUnreadCount = useCallback(async () => {
    const requestVersion = notificationEventVersionRef.current;
    const requestUserId = loadedUserIdRef.current;

    try {
      const response = await axios.get("/notifications/unread-count");
      const count =
        response.data?.unread ??
        response.data?.count ??
        response.data?.unreadCount ??
        0;
      if (
        notificationEventVersionRef.current === requestVersion &&
        loadedUserIdRef.current === requestUserId
      ) {
        setUnreadCount(Number(count) || 0);
      }
    } catch (error) {
      console.error("Failed to refresh unread notifications count:", error);
    }
  }, []);

  const refreshUnreadConversationCount = useCallback(async () => {
    const requestVersion = ++unreadConversationCountRequestVersionRef.current;
    const requestUserId = loadedUserIdRef.current;

    try {
      const response = await axios.get("/messages/unread/count");
      if (
        loadedUserIdRef.current !== requestUserId ||
        unreadConversationCountRequestVersionRef.current !== requestVersion
      ) return;
      updateUnreadConversationCount(
        Number(response.data?.unreadConversationCount) || 0,
      );
    } catch (error) {
      console.error("Failed to refresh unread conversations count:", error);
    }
  }, [updateUnreadConversationCount]);

  const sendChatMessage = useCallback(
    (payload) =>
      new Promise((resolve, reject) => {
        const socket = socketRef.current;
        if (!socket) {
          reject(new Error("Chat connection is unavailable. Please retry."));
          return;
        }

        socket.timeout(15000).emit(
          "chat:send-message",
          payload,
          (timeoutError, response) => {
            if (timeoutError) {
              reject(new Error("Message send timed out. Please retry."));
              return;
            }
            if (response?.success) {
              resolve(response);
              return;
            }

            const error = new Error(response?.message || "Failed to send message.");
            error.response = {
              status: response?.statusCode || 500,
              data: response,
            };
            reject(error);
          },
        );
      }),
    [],
  );

  const refreshNotifications = useCallback(async () => {
    const requestVersion = notificationEventVersionRef.current;
    const requestUserId = loadedUserIdRef.current;

    try {
      const response = await axios.get("/notifications");
      if (loadedUserIdRef.current !== requestUserId) return;

      const payload =
        response.data?.notifications ||
        response.data?.data ||
        response.data ||
        [];
      if (!Array.isArray(payload)) return;

      setNotifications((current) => {
        const byId = new Map(
          payload.map((item) => [getNotificationId(item), item]),
        );
        if (notificationEventVersionRef.current !== requestVersion) {
          current.forEach((item) => {
            const id = getNotificationId(item);
            if (id && notificationIdsRef.current.has(id)) byId.set(id, item);
          });
        }
        const merged = [...byId.values()].filter(Boolean);
        notificationIdsRef.current = new Set(
          merged.map(getNotificationId).filter(Boolean),
        );
        return merged.sort(
          (a, b) =>
            new Date(b.createdAt || 0) - new Date(a.createdAt || 0),
        );
      });
    } catch (error) {
      console.error("Failed to refresh notifications:", error);
    }
  }, []);

  useEffect(() => {
    const userId = getTokenUserId(token);
    const normalizedUserId = userId?.toString() || null;
    if (loadedUserIdRef.current !== normalizedUserId) {
      loadedUserIdRef.current = normalizedUserId;
      lastEventIdRef.current = null;
      notificationIdsRef.current.clear();
      messageIdsRef.current.clear();
      seenMessageIdsRef.current.clear();
      unreadConversationCountRequestVersionRef.current += 1;
      notificationEventVersionRef.current += 1;
      messageEventVersionRef.current = 0;
      userStatusEventVersionRef.current = 0;
      hadConnectionRef.current = false;
      setUnreadCount(0);
      updateUnreadConversationCount(0);
      setNotifications([]);
      setLatestNotification(null);
      setLatestMessage(null);
      setMessageEvents([]);
      setMessageEventVersion(0);
      setMessageSeenEvents([]);
      setUserStatusEvents([]);
    }

    if (!token || !userId) {
      return undefined;
    }

    let stopped = false;
    let controller;
    let socket;

    const handleEvent = (event) => {
      if (event.id) lastEventIdRef.current = event.id;

      if (event.type === "sync-required") {
        void refreshNotifications();
        void refreshUnreadCount();
        void refreshUnreadConversationCount();
      }

      if (
        event.type === "new-notification" ||
        event.type === "notification" ||
        event.type === "notification-created"
      ) {
        const notification =
          event.type === "notification-created"
            ? event.data?.notification
            : event.data;
        if (!notification || notification.type === "message") return;
        const id = getNotificationId(notification);
        if (id && notificationIdsRef.current.has(id)) return;

        const normalized = {
          ...notification,
          _id: id || `realtime-${event.id || Date.now()}`,
          createdAt: notification.createdAt || new Date().toISOString(),
        };
        if (id) notificationIdsRef.current.add(id);
        notificationEventVersionRef.current += 1;
        setNotifications((current) =>
          current.some(
            (item) => getNotificationId(item) === getNotificationId(normalized),
          )
            ? current
            : [normalized, ...current],
        );
        if (!normalized.isRead) setUnreadCount((count) => count + 1);
        setLatestNotification(normalized);
        return;
      }

      if (event.type === "notification-read") {
        notificationEventVersionRef.current += 1;
        const id = event.data?.notificationId?.toString();
        const target = notificationsRef.current.find(
          (item) => getNotificationId(item) === id,
        );
        if (target && !target.isRead) {
          setUnreadCount((count) => Math.max(0, count - 1));
        }
        setNotifications((current) =>
          current.map((item) =>
            getNotificationId(item) === id ? { ...item, isRead: true } : item,
          ),
        );
        return;
      }

      if (event.type === "all-notifications-read") {
        notificationEventVersionRef.current += 1;
        setUnreadCount(0);
        setNotifications((current) =>
          current.map((item) => ({ ...item, isRead: true })),
        );
        return;
      }

      if (event.type === "notification-deleted") {
        notificationEventVersionRef.current += 1;
        const id = event.data?.notificationId?.toString();
        const target = notificationsRef.current.find(
          (item) => getNotificationId(item) === id,
        );
        if (target && !target.isRead) {
          setUnreadCount((count) => Math.max(0, count - 1));
        }
        setNotifications((current) =>
          current.filter((item) => getNotificationId(item) !== id),
        );
        return;
      }

      if (event.type === "unread-conversation-count") {
        unreadConversationCountRequestVersionRef.current += 1;
        updateUnreadConversationCount(
          Number(event.data?.unreadConversationCount) || 0,
        );
        return;
      }

      if (event.type === "chat-read") {
        void refreshUnreadConversationCount();
        return;
      }

      if (event.type === "new-message") {
        const message = event.data;
        const id = getMessageId(message);
        const senderId =
          message?.sender?._id?.toString?.() ||
          message?.senderId?.toString?.() ||
          message?.sender?.toString?.();
        if (!id || messageIdsRef.current.has(id) || senderId === normalizedUserId) {
          return;
        }

        messageIdsRef.current.add(id);
        if (messageIdsRef.current.size > 500) {
          messageIdsRef.current.delete(messageIdsRef.current.values().next().value);
        }
        messageEventVersionRef.current += 1;
        const normalized = {
          ...message,
          eventVersion: messageEventVersionRef.current,
        };
        setLatestMessage(normalized);
        setMessageEventVersion(normalized.eventVersion);
        setMessageEvents((current) => [...current, normalized].slice(-100));
        void refreshUnreadConversationCount();
        return;
      }

      if (event.type === "message-seen") {
        const messageId = event.data?.messageId?.toString?.();
        if (!messageId || seenMessageIdsRef.current.has(messageId)) return;

        seenMessageIdsRef.current.add(messageId);
        if (seenMessageIdsRef.current.size > 500) {
          seenMessageIdsRef.current.delete(
            seenMessageIdsRef.current.values().next().value,
          );
        }

        void refreshUnreadConversationCount();
        setMessageSeenEvents((current) =>
          [
            ...current,
            {
              ...event.data,
              messageId,
              seenByCurrentUser:
                event.data?.seenBy?.toString?.() === normalizedUserId,
            },
          ].slice(-100),
        );
        return;
      }

      if (event.type === "user-status-changed") {
        userStatusEventVersionRef.current += 1;
        setUserStatusEvents((current) =>
          [
            ...current,
            {
              ...event.data,
              eventVersion: userStatusEventVersionRef.current,
            },
          ].slice(-100),
        );
      }
    };

    const parseFrame = (frame) => {
      const dataLines = [];
      for (const line of frame.split("\n")) {
        if (line.startsWith("id:")) {
          lastEventIdRef.current = line.slice(3).trim();
        } else if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).trimStart());
        }
      }
      if (!dataLines.length) return;
      try {
        const parsedEvent = JSON.parse(dataLines.join("\n"));
        if (CHAT_EVENT_TYPES.has(parsedEvent.type)) return;
        handleEvent(parsedEvent);
      } catch (error) {
        console.error("Failed to parse real-time event:", error);
      }
    };

    const consumeStream = async (response, signal) => {
      if (!response.body) throw new Error("SSE response has no readable body.");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (!signal.aborted) {
        const { value, done } = await reader.read();
        if (done) throw new Error("Real-time stream closed.");
        buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, "\n");
        let boundary = buffer.indexOf("\n\n");
        while (boundary !== -1) {
          parseFrame(buffer.slice(0, boundary));
          buffer = buffer.slice(boundary + 2);
          boundary = buffer.indexOf("\n\n");
        }
      }
    };

    const runStream = async () => {
      socket = io(API_URL.replace(/\/api\/?$/, ""), {
        auth: { token },
        withCredentials: true,
      });
      socketRef.current = socket;
      socket.on("chat:event", handleEvent);

      void refreshUnreadConversationCount();
      let retryDelay = 1000;
      while (!stopped) {
        controller = new AbortController();
        try {
          setConnectionStatus("connecting");
          const headers = { Authorization: `Bearer ${token}` };
          if (lastEventIdRef.current) {
            headers["Last-Event-ID"] = lastEventIdRef.current;
          }
          const response = await fetch(`${API_URL}/events/stream`, {
            method: "GET",
            headers,
            signal: controller.signal,
            credentials: "include",
          });

          if (response.status === 401 || response.status === 403) {
            setConnectionStatus("unauthorized");
            return;
          }
          if (!response.ok) {
            throw new Error(`Real-time stream returned HTTP ${response.status}.`);
          }

          const isReconnect = hadConnectionRef.current;
          hadConnectionRef.current = true;
          retryDelay = 1000;
          setConnectionStatus("connected");
          void refreshNotifications();
          void refreshUnreadCount();
          void refreshUnreadConversationCount();
          if (isReconnect) {
            setRealtimeReconnectVersion((version) => version + 1);
          }
          await consumeStream(response, controller.signal);
        } catch (error) {
          if (stopped || error.name === "AbortError") return;
          setConnectionStatus("reconnecting");
          if (hadConnectionRef.current) {
            void refreshNotifications();
            void refreshUnreadCount();
            void refreshUnreadConversationCount();
            setRealtimeReconnectVersion((version) => version + 1);
          }
          await new Promise((resolve) => setTimeout(resolve, retryDelay));
          retryDelay = Math.min(retryDelay * 2, 30000);
        }
      }
    };

    void runStream();
    return () => {
      stopped = true;
      controller?.abort();
      socket?.off("chat:event", handleEvent);
      socket?.disconnect();
      if (socketRef.current === socket) socketRef.current = null;
      setConnectionStatus("disconnected");
    };
  }, [
    token,
    refreshNotifications,
    refreshUnreadCount,
    refreshUnreadConversationCount,
    updateUnreadConversationCount,
  ]);

  const clearLatestNotification = useCallback(() => {
    setLatestNotification(null);
  }, []);

  return (
    <NotificationContext.Provider
      value={{
        unreadCount,
        unreadConversationCount,
        notifications,
        latestNotification,
        latestMessage,
        messageEvents,
        messageEventVersion,
        messageSeenEvents,
        userStatusEvents,
        connectionStatus,
        realtimeReconnectVersion,
        refreshUnreadCount,
        refreshUnreadConversationCount,
        refreshNotifications,
        setUnreadCount,
        setUnreadConversationCount: updateUnreadConversationCount,
        setNotifications,
        clearLatestNotification,
        sendChatMessage,
        API_ORIGIN: API_URL.replace(/\/api\/?$/, ""),
      }}
    >
      {children}
      {fcmPrompt && (
        <FcmPermissionDialog
          permission={fcmPrompt}
          isRegistering={isRegisteringFcm}
          error={fcmRegistrationError}
          onEnable={enableFcmNotifications}
          onDismiss={dismissFcmPrompt}
        />
      )}
    </NotificationContext.Provider>
  );
};
