import {
  useState,
  useEffect,
  useContext,
  useRef,
  useCallback,
} from "react";
import { useNavigate } from "react-router-dom";
import { ChatContext } from "../context/ChatContext";
import { NotificationContext } from "../context/NotificationContext";
import ContentLoader from "../components/ContentLoader";
import axios from "../api/axios";

// Helper to safely slice text for mobile preview layouts
const truncateText = (text, maxLength = 60) => {
  if (!text) return "";
  return text.length > maxLength ? `${text.substring(0, maxLength)}...` : text;
};

const formatConversationTime = (timestamp) => {
  if (!timestamp) return "";

  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return "";
  }

  const now = new Date();

  const isToday = date.toDateString() === now.toDateString();

  if (isToday) {
    return date.toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
  }

  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);

  if (date.toDateString() === yesterday.toDateString()) {
    return "Yesterday";
  }

  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });
};

const isMessageNewer = (messageTime, messageId, currentTime, currentId) => {
  const messageTimestamp = new Date(messageTime || 0).getTime();
  const currentTimestamp = new Date(currentTime || 0).getTime();
  if (messageTimestamp !== currentTimestamp) {
    return messageTimestamp > currentTimestamp;
  }

  return String(messageId || "").localeCompare(String(currentId || "")) > 0;
};

const ConversationsList = () => {
  const navigate = useNavigate();

  const { setSelectedChat } = useContext(ChatContext);

  const {
    messageEvents,
    messageEventVersion,
    messageSeenEvents,
    realtimeReconnectVersion,
    setUnreadConversationCount,
    refreshUnreadConversationCount,
  } = useContext(NotificationContext);

  const [loading, setLoading] = useState(true);
  const [conversations, setConversations] = useState([]);
  const [error, setError] = useState(null);
  const fetchRequestIdRef = useRef(0);
  const mountedRef = useRef(true);
  const processedMessageIdsRef = useRef(new Set());
  const processedSeenMessageIdsRef = useRef(new Set());
  const lastMessageEventVersionRef = useRef(0);
  const latestMessageByChatRef = useRef(new Map());
  const recentlyReadChatIdsRef = useRef(new Set());

  const [chatToDelete, setChatToDelete] = useState(null);
  const [toastMessage, setToastMessage] = useState("");

  const fetchMatches = useCallback(async () => {
    const requestId = ++fetchRequestIdRef.current;

    try {
      const response = await axios.get("/matches");
      if (!mountedRef.current || requestId !== fetchRequestIdRef.current) return;

      setError(null);
      const responseData = response.data;
      const rawMatches = Array.isArray(responseData)
        ? responseData
        : responseData.matches || responseData.data || [];

      const formattedConversations = rawMatches.map((match) => {
        const matchUser = match.user || match.matchedUser || match || {};
        const chatId = match.chatId || match._id || match.id;
        const recentlyRead = recentlyReadChatIdsRef.current.has(
          chatId?.toString(),
        );
        const unreadCount = recentlyRead ? 0 : Number(match.unreadCount) || 0;

        return {
          id: match._id || match.id,
          chatId,
          name: matchUser?.fullName || matchUser?.name || "User",
          lastMessage: match.lastMessage || "No messages yet",
          isLastMessageUser: Boolean(match.isLastMessageUser),
          timestamp:
            match.lastMessageAt || match.updatedAt || match.createdAt || "",
          lastMessageId: match.lastMessageId || null,
          unreadCount,
          isRead: unreadCount === 0,
          isOnline: matchUser?.status === "online",
          image:
            matchUser?.photo ||
            matchUser?.image ||
            matchUser?.avatar ||
            matchUser?.profilePicture ||
            "",
          raw: match,
        };
      });

      const reconciledConversations = formattedConversations.map((conversation) => {
        const latestMessage = latestMessageByChatRef.current.get(
          conversation.chatId?.toString(),
        );
        if (
          !latestMessage ||
          !isMessageNewer(
            latestMessage.createdAt,
            latestMessage._id || latestMessage.id,
            conversation.timestamp,
            conversation.lastMessageId,
          )
        ) {
          return conversation;
        }

        const latestMessagePreview =
          latestMessage.message ||
          {
            image: "Photo",
            audio: "Audio message",
            video: "Video",
          }[latestMessage.messageType] ||
          "New message";
        return {
          ...conversation,
          lastMessage: latestMessagePreview,
          timestamp: latestMessage.createdAt || conversation.timestamp,
          lastMessageId: latestMessage._id || latestMessage.id,
          isLastMessageUser: false,
        };
      });

      reconciledConversations.sort(
        (a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0)
      );
      setConversations((current) =>
        reconciledConversations.map((conversation) => {
          const previous = current.find(
            (item) =>
              item.chatId?.toString() === conversation.chatId?.toString() ||
              item.id?.toString() === conversation.id?.toString(),
          );
          if (
            !previous ||
            !isMessageNewer(
              previous.timestamp,
              previous.lastMessageId,
              conversation.timestamp,
              conversation.lastMessageId,
            )
          ) {
            return conversation;
          }

          return {
            ...conversation,
            lastMessage: previous.lastMessage,
            isLastMessageUser: previous.isLastMessageUser,
            timestamp: previous.timestamp,
            unreadCount: previous.unreadCount,
            isRead: previous.isRead,
          };
        }),
      );
    } catch (err) {
      console.error("Failed to fetch matches from server:", err);

      if (mountedRef.current && requestId === fetchRequestIdRef.current) {
        setError("Failed to load conversations. Please try again later.");
      }
    } finally {
      if (mountedRef.current && requestId === fetchRequestIdRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    void Promise.resolve().then(fetchMatches);

    return () => {
      mountedRef.current = false;
      fetchRequestIdRef.current += 1;
    };
  }, [fetchMatches]);

  useEffect(() => {
    if (realtimeReconnectVersion > 0) {
      void Promise.resolve().then(fetchMatches);
    }
  }, [realtimeReconnectVersion, fetchMatches]);

  useEffect(() => {
    for (const message of messageEvents) {
      if (message.eventVersion <= lastMessageEventVersionRef.current) continue;
      lastMessageEventVersionRef.current = message.eventVersion;

      const messageId = message?._id || message?.id;
      const normalizedMessageId = messageId?.toString();
      if (!normalizedMessageId || processedMessageIdsRef.current.has(normalizedMessageId)) {
        continue;
      }

      processedMessageIdsRef.current.add(normalizedMessageId);
      const chatId =
        message.chat?._id ||
        message.chat?.toString?.() ||
        message.chatId?.toString?.();

      if (!chatId) continue;

      const timestamp = message.createdAt || new Date().toISOString();
      const existingLatestMessage = latestMessageByChatRef.current.get(chatId);
      if (
        !existingLatestMessage ||
        isMessageNewer(
          timestamp,
          messageId,
          existingLatestMessage.createdAt,
          existingLatestMessage._id || existingLatestMessage.id,
        )
      ) {
        latestMessageByChatRef.current.set(chatId, message);
      }

      const existingConversation = conversations.find(
        (chat) =>
          chat.chatId?.toString() === chatId ||
          chat.id?.toString() === chatId
      );

      if (!existingConversation) {
        void Promise.resolve().then(fetchMatches);
        continue;
      }

      const messagePreview =
        message.message ||
        {
          image: "Photo",
          audio: "Audio message",
          video: "Video",
        }[message.messageType] ||
        "New message";
      recentlyReadChatIdsRef.current.delete(chatId);

      void Promise.resolve().then(() => {
        if (!mountedRef.current) return;

        setConversations((prev) => {
          const index = prev.findIndex(
            (chat) =>
              chat.chatId?.toString() === chatId ||
              chat.id?.toString() === chatId
          );
          if (index === -1) return prev;

          const current = prev[index];
          const isNewerMessage = isMessageNewer(
            timestamp,
            normalizedMessageId,
            current.timestamp,
            current.lastMessageId,
          );
          const updated = {
            ...current,
            isRead: false,
            unreadCount: Number(current.unreadCount || 0) + 1,
            ...(isNewerMessage
              ? {
                  lastMessage: messagePreview,
                  isLastMessageUser: false,
                  timestamp,
                  lastMessageId: normalizedMessageId,
                }
              : {}),
          };

          const next = [...prev];
          if (isNewerMessage) {
            next.splice(index, 1);
            next.push(updated);
            next.sort(
              (a, b) =>
                new Date(b.timestamp || 0) - new Date(a.timestamp || 0),
            );
          } else {
            next[index] = updated;
          }
          return next;
        });
      });
    }
  }, [messageEvents, messageEventVersion, conversations, fetchMatches]);

  useEffect(() => {
    for (const event of messageSeenEvents) {
      const messageId = event.messageId?.toString();
      if (
        !event.seenByCurrentUser ||
        !messageId ||
        processedSeenMessageIdsRef.current.has(messageId)
      ) {
        continue;
      }

      processedSeenMessageIdsRef.current.add(messageId);
      const chatId = event.chatId?.toString?.();
      if (!chatId) continue;

      void Promise.resolve().then(() => {
        setConversations((current) =>
          current.map((conversation) => {
            if (
              conversation.chatId?.toString() !== chatId &&
              conversation.id?.toString() !== chatId
            ) {
              return conversation;
            }

            const unreadCount = Math.max(
              0,
              Number(conversation.unreadCount || 0) - 1,
            );
            return {
              ...conversation,
              unreadCount,
              isRead: unreadCount === 0,
            };
          }),
        );
      });
    }
  }, [messageSeenEvents]);

  // Auto-dismiss success toast after 3 seconds
  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => {
        setToastMessage("");
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);

  const markConversationAsRead = (chat) => {
    const chatId = chat.chatId?.toString();
    if (!chatId || Number(chat.unreadCount) <= 0) return;

    recentlyReadChatIdsRef.current.add(chatId);
    setConversations((prev) =>
      prev.map((item) =>
        item.chatId?.toString() === chatId ||
        item.id?.toString() === chatId
          ? {
              ...item,
              isRead: true,
              unreadCount: 0,
            }
          : item
      )
    );
    setUnreadConversationCount((count) => Math.max(0, Number(count || 0) - 1));

    void axios
      .patch(`/messages/chat/${chatId}/read`)
      .then((response) => {
        const count = Number(response.data?.unreadConversationCount);
        if (Number.isFinite(count)) setUnreadConversationCount(count);
        else void refreshUnreadConversationCount();
      })
      .catch((error) => {
        console.error("Failed to mark conversation as read:", error);
        recentlyReadChatIdsRef.current.delete(chatId);
        void fetchMatches();
        void refreshUnreadConversationCount();
      });
  };

  // Handle selecting chat and marking it as read before navigating.
  const handleSelectChat = (chat) => {
    markConversationAsRead(chat);
    const updatedChat = {
      ...chat,
      isRead: true,
      unreadCount: 0,
    };

    setSelectedChat(updatedChat);

    navigate(`/chat/${chat.chatId}`, {
      state: {
        chat: updatedChat,
      },
    });
  };

  const handleMarkRead = (e, chat) => {
    e.stopPropagation();
    markConversationAsRead(chat);
  };

  // Trigger modal confirmation dialog
  const promptDeleteChat = (e, chat) => {
    e.stopPropagation();
    setChatToDelete(chat);
  };

  // Execute deletion upon confirmation inside the popup
  const confirmDeleteChat = async () => {
    if (!chatToDelete) return;

    try {
      const targetId = chatToDelete.id;
      setConversations((prev) => prev.filter((chat) => chat.id !== targetId));
      setChatToDelete(null);
      setToastMessage("Chat deleted successfully.");

      await axios.delete(`/matches/${targetId}`);
    } catch (err) {
      console.error("Error deleting chat on server:", err);
    }
  };

  if (loading) {
    return <ContentLoader variant="conversations" message="Loading conversations..." />;
  }

  return (
    <div
      className="min-vh-100 d-flex flex-column position-relative"
      style={{ backgroundColor: "#fbf6f0" }}
    >
      {/* Dynamic Toast Banner */}
      {toastMessage && (
        <div
          className="position-fixed top-0 end-0 m-3 z-3 bg-dark text-white px-3 py-2 rounded-3 shadow d-flex align-items-center gap-2"
          style={{ transition: "all 0.3s ease-in-out" }}
        >
          <i className="bi bi-check-circle-fill text-success"></i>
          <span style={{ fontSize: "0.875rem" }}>{toastMessage}</span>
        </div>
      )}

      <main
        className="flex-grow-1 px-3 px-md-4 py-2 mx-auto w-100 overflow-hidden"
        style={{ maxWidth: "1200px" }}
      >
        {/* Error Notification banner */}
        {error && (
          <div
            className="alert alert-danger rounded-3 mb-3 text-center fs-6"
            role="alert"
          >
            {error}
          </div>
        )}

        <div className="d-flex flex-column gap-3">
          {conversations.length === 0 && !error ? (
            <div className="text-center text-muted py-5">
              <i className="bi bi-chat-dots fs-1 d-block mb-2 opacity-50"></i>
              <p className="m-0" style={{ fontSize: "0.9rem" }}>
                No matches or conversations found.
              </p>
            </div>
          ) : (
            conversations.map((chat) => (
              <div
                key={chat.id}
                onClick={() => handleSelectChat(chat)}
                className="card border-0 rounded-4 shadow-sm bg-white p-3 d-flex flex-row align-items-center justify-content-between row-clickable overflow-hidden position-relative"
                style={{
                  border: "1px solid rgba(0,0,0,0.03)",
                  cursor: "pointer",
                }}
              >
                {/* Left Area: Avatar & Message Details */}
                <div
                  className="d-flex align-items-center gap-2 gap-sm-3 flex-grow-1 min-w-0 me-2"
                  style={{ minWidth: 0 }}
                >
                  {/* Dynamic Avatar with online status visual marker */}
                  <div className="position-relative flex-shrink-0">
                    <img
                      src={chat.image}
                      alt={chat.name}
                      className="rounded-3 object-cover d-block"
                      style={{
                        width: "48px",
                        height: "48px",
                        objectFit: "cover",
                      }}
                    />
                    <span
                      className="position-absolute bottom-0 end-0 rounded-circle border border-2 border-white"
                      style={{
                        width: "12px",
                        height: "12px",
                        backgroundColor: chat.isOnline ? "#198754" : "#6c757d",
                        transform: "translate(25%, 25%)",
                      }}
                      title={chat.isOnline ? "Online" : "Offline"}
                    ></span>
                  </div>

                  {/* Text Container with dynamic names & message text preview */}
                  <div className="min-w-0 flex-grow-1" style={{ minWidth: 0 }}>
                    <div className="d-flex align-items-center gap-2">
                      <h5
                        className="m-0 fs-6 fw-bold text-dark text-truncate"
                        style={{ fontFamily: "Georgia, serif" }}
                      >
                        {chat.name}
                      </h5>
                      {!chat.isRead && (
                        <span
                          className="p-1 bg-danger border border-light rounded-circle flex-shrink-0"
                          title="Unread"
                        ></span>
                      )}
                    </div>

                    <p
                      className={`m-0 text-truncate d-block ${!chat.isRead ? "fw-bold text-dark" : "text-muted"}`}
                      style={{ fontSize: "0.825rem" }}
                    >
                      {chat.isLastMessageUser
                        ? `You: ${truncateText(chat.lastMessage, 50)}`
                        : truncateText(chat.lastMessage, 55)}
                    </p>
                  </div>
                </div>

                {/* Right Area: Timestamps & Interactive Action Buttons */}
                <div className="d-flex align-items-center gap-2 flex-shrink-0 ms-auto">
                  <div className="d-flex flex-column align-items-end me-1">
                    {chat.timestamp && (
                      <span
                        className={`${!chat.isRead ? "fw-bold" : "text-muted"}`}
                        style={{
                          fontSize: "0.7rem",
                          whiteSpace: "nowrap",
                          color: !chat.isRead ? "#73112d" : undefined,
                        }}
                      >
                        {formatConversationTime(chat.timestamp)}
                      </span>
                    )}

                    {/* Unread Message Counter Badge */}
                    {chat.unreadCount > 0 && (
                      <span
                        className="badge rounded-pill bg-danger mt-1 d-inline-flex align-items-center justify-content-center"
                        style={{
                          fontSize: "0.65rem",
                          minWidth: "18px",
                          height: "18px",
                        }}
                        title={`${chat.unreadCount} unread messages`}
                      >
                        {chat.unreadCount}
                      </span>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="d-flex align-items-center gap-1 flex-shrink-0">
                    {chat.unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={(e) => handleMarkRead(e, chat)}
                        className="btn btn-sm p-1 rounded-circle border-0 d-flex align-items-center justify-content-center text-secondary flex-shrink-0"
                        style={{
                          width: "30px",
                          height: "30px",
                          backgroundColor: "#f8f9fa",
                        }}
                        title="Mark as Read"
                        aria-label={`Mark ${chat.name}'s conversation as read`}
                      >
                        <i className="bi bi-envelope-open fs-6"></i>
                      </button>
                    )}

                    {/* Delete Chat Button */}
                    <button
                      type="button"
                      onClick={(e) => promptDeleteChat(e, chat)}
                      className="btn btn-sm p-1 rounded-circle border-0 d-flex align-items-center justify-content-center text-danger flex-shrink-0"
                      style={{
                        width: "30px",
                        height: "30px",
                        backgroundColor: "#fce8e6",
                      }}
                      title="Delete Conversation"
                    >
                      <i className="bi bi-trash fs-6"></i>
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      </main>

      {/* Confirmation Modal Overlay */}
      {chatToDelete && (
        <div
          className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center z-3 px-3"
          style={{ backgroundColor: "rgba(0,0,0,0.4)" }}
          onClick={() => setChatToDelete(null)}
        >
          <div
            className="bg-white rounded-4 p-4 shadow-lg w-100"
            style={{ maxWidth: "400px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <h5
              className="fw-bold mb-2"
              style={{ fontFamily: "Georgia, serif", color: "#5c1d24" }}
            >
              Delete Conversation?
            </h5>
            <p className="text-muted mb-4" style={{ fontSize: "0.875rem" }}>
              Are you sure you want to delete your conversation with{" "}
              <strong>{chatToDelete.name}</strong>? This action cannot be
              undone.
            </p>
            <div className="d-flex justify-content-end gap-2">
              <button
                type="button"
                className="btn btn-light rounded-3 px-3 border-0"
                style={{ fontSize: "0.875rem" }}
                onClick={() => setChatToDelete(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger rounded-3 px-3"
                style={{ fontSize: "0.875rem" }}
                onClick={confirmDeleteChat}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ConversationsList;