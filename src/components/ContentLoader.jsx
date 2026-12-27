import "./ContentLoader.css";

export const SkeletonBlock = ({ className = "" }) => (
  <span
    className={`page-skeleton-block ${className}`.trim()}
    aria-hidden="true"
  />
);

const SkeletonLines = ({ count = 3 }) => (
  <div className="page-skeleton-lines" aria-hidden="true">
    {Array.from({ length: count }, (_, index) => (
      <span className="page-skeleton-block page-skeleton-line" key={index} />
    ))}
  </div>
);

const SkeletonRows = ({ count = 5, variant = "row" }) => (
  <div className={`page-skeleton-rows page-skeleton-rows--${variant}`} aria-hidden="true">
    {Array.from({ length: count }, (_, index) => (
      <div className="page-skeleton-row" key={index}>
        <span className="page-skeleton-block page-skeleton-avatar" />
        <SkeletonLines count={2} />
      </div>
    ))}
  </div>
);

const SkeletonCards = ({ count = 3 }) => (
  <div className="page-skeleton-cards" aria-hidden="true">
    {Array.from({ length: count }, (_, index) => (
      <div className="page-skeleton-card" key={index}>
        <span className="page-skeleton-block page-skeleton-card-image" />
        <SkeletonLines count={3} />
      </div>
    ))}
  </div>
);

const SkeletonContent = ({ variant }) => {
  if (variant === "conversations" || variant === "notifications" || variant === "table") {
    return (
      <>
        <span className="page-skeleton-block page-skeleton-title" aria-hidden="true" />
        <SkeletonRows count={variant === "table" ? 7 : 6} variant={variant} />
      </>
    );
  }

  if (variant === "chat" || variant === "admin-chat") {
    return (
      <div className="page-skeleton-chat" aria-hidden="true">
        <div className="page-skeleton-chat-header">
          <span className="page-skeleton-block page-skeleton-avatar" />
          <SkeletonLines count={2} />
        </div>
        <div className="page-skeleton-chat-messages">
          <span className="page-skeleton-block page-skeleton-bubble page-skeleton-bubble--left" />
          <span className="page-skeleton-block page-skeleton-bubble page-skeleton-bubble--right" />
          <span className="page-skeleton-block page-skeleton-bubble page-skeleton-bubble--left" />
          <span className="page-skeleton-block page-skeleton-bubble page-skeleton-bubble--right" />
        </div>
        <span className="page-skeleton-block page-skeleton-composer" />
      </div>
    );
  }

  if (variant === "profile" || variant === "user-profile") {
    return (
      <div className="page-skeleton-profile" aria-hidden="true">
        <span className="page-skeleton-block page-skeleton-cover" />
        <span className="page-skeleton-block page-skeleton-profile-avatar" />
        <SkeletonLines count={4} />
        <SkeletonCards count={2} />
      </div>
    );
  }

  if (variant === "discovery") {
    return (
      <div className="page-skeleton-discovery" aria-hidden="true">
        <span className="page-skeleton-block page-skeleton-title" />
        <span className="page-skeleton-block page-skeleton-discovery-card" />
        <SkeletonLines count={2} />
      </div>
    );
  }

  if (variant === "users-grid" || variant === "packages") {
    return (
      <>
        <span className="page-skeleton-block page-skeleton-title" aria-hidden="true" />
        <SkeletonCards count={variant === "packages" ? 3 : 4} />
      </>
    );
  }

  if (variant === "diary" || variant === "planner") {
    return (
      <>
        <span className="page-skeleton-block page-skeleton-title" aria-hidden="true" />
        <SkeletonCards count={variant === "planner" ? 2 : 3} />
      </>
    );
  }

  if (variant === "payment") {
    return (
      <div className="page-skeleton-payment" aria-hidden="true">
        <span className="page-skeleton-block page-skeleton-payment-icon" />
        <SkeletonLines count={3} />
      </div>
    );
  }

  return (
    <>
      <span className="page-skeleton-block page-skeleton-title" aria-hidden="true" />
      <SkeletonRows />
    </>
  );
};

const ContentLoader = ({ message, variant = "rows" }) => (
  <div
    className={`page-skeleton page-skeleton--${variant}`}
    role="status"
    aria-label={message || "Loading page content"}
    aria-busy="true"
  >
    <span className="visually-hidden">{message || "Loading page content"}</span>
    <SkeletonContent variant={variant} />
  </div>
);

export default ContentLoader;
