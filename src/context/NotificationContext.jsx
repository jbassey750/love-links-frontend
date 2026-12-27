import { createContext } from "react";

export const NotificationContext = createContext({
  unreadCount: 0,
  unreadConversationCount: 0,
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
  refreshUnreadConversationCount: async () => {},
  refreshNotifications: async () => {},
  setUnreadCount: () => {},
  setUnreadConversationCount: () => {},
  setNotifications: () => {},
  clearLatestNotification: () => {},
  sendChatMessage: async () => {},
  API_ORIGIN: "",
});
