const FcmPermissionDialog = ({
  permission,
  isRegistering,
  error,
  onEnable,
  onDismiss,
}) => (
  <div
    className="position-fixed top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center p-3"
    style={{ zIndex: 2000, backgroundColor: "rgba(0, 0, 0, 0.45)" }}
  >
    <section
      role="dialog"
      aria-modal="true"
      aria-labelledby="fcm-permission-title"
      className="card border-0 shadow-lg rounded-4 w-100"
      style={{ maxWidth: "440px" }}
    >
      <div className="card-body p-4 p-sm-5 text-center">
        <div
          className="rounded-circle d-inline-flex align-items-center justify-content-center mb-3"
          style={{
            width: "56px",
            height: "56px",
            color: "#5c1d24",
            backgroundColor: "#f8e9eb",
          }}
          aria-hidden="true"
        >
          <i className="bi bi-chat-dots fs-3"></i>
        </div>
        <h2 id="fcm-permission-title" className="h5 fw-bold mb-2">
          Get chat notifications
        </h2>
        {permission === "denied" ? (
          <p className="text-muted mb-4">
            Notifications are blocked by your browser. Allow them for this site
            in your browser’s site settings, then reload Enamora.
          </p>
        ) : permission === "granted" ? (
          <p className="text-muted mb-4">
            Browser permission is granted, but this device could not be
            registered for push notifications. You can retry now.
          </p>
        ) : (
          <p className="text-muted mb-4">
            Allow notifications so we can let you know when someone sends you a
            chat message, even when Enamora isn’t open.
          </p>
        )}
        {error && (
          <div className="alert alert-danger py-2 text-start" role="alert">
            {error}
          </div>
        )}
        <div className="d-flex justify-content-center gap-2">
          <button
            type="button"
            className="btn btn-outline-secondary rounded-pill px-4"
            onClick={onDismiss}
            disabled={isRegistering}
          >
            {permission === "denied" ? "Close" : "Not now"}
          </button>
          {permission !== "denied" && (
            <button
              type="button"
              className="btn text-white rounded-pill px-4"
              style={{ backgroundColor: "#5c1d24" }}
              onClick={onEnable}
              disabled={isRegistering}
            >
              {isRegistering ? (
                <>
                  <span
                    className="spinner-border spinner-border-sm me-2"
                    aria-hidden="true"
                  />
                  Registering…
                </>
              ) : permission === "granted" ? (
                "Retry registration"
              ) : (
                "Enable notifications"
              )}
            </button>
          )}
        </div>
      </div>
    </section>
  </div>
);

export default FcmPermissionDialog;
