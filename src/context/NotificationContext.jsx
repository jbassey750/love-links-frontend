import { createContext } from "react";

export const NotificationContext = createContext({
  unreadCount: 0,
  unreadMessageCount: 0,
  notifications: [],
  latestNotification: null,
  latestMessage: null,
  messageEvents: [],
  messageEventVersion: 0,
  messageSeenEvents: [],
  userStatusEvents: [],
  connectionStatus: "disconnected",
  realtimeReconnectVersion: 0,
  refreshUnreadCount: async () => {},
  refreshUnreadMessageCount: async () => {},
  refreshNotifications: async () => {},
  setUnreadCount: () => {},
  setNotifications: () => {},
  clearLatestNotification: () => {},
  API_ORIGIN: "",
});
