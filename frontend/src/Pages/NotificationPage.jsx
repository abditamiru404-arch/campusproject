import { useEffect, useState } from "react";
import { Bell, RefreshCw } from "lucide-react";
import DashboardChildPageTemplate from "../ui/Templates/DashboardChildPageTemplate";
import NotificationMessage from "../Components/NotificationMessage";
import { EmptyState, ErrorState, LoadingState } from "../ui/common/States";
import { getApiErrorMessage } from "../utils/apiError";
import api from "../api/axios";

/**
 * Notifications inbox (all roles).
 *
 * Previously this page had no loading and no error state: a failed request
 * rendered the "No notifications" empty state, which told the user they were
 * "all caught up" when the request had actually failed. It also used the array
 * index as a React key.
 *
 * Endpoint (unchanged): GET /api/notifications/my → { notifications: [...] }
 */
const NotificationPage = () => {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    api
      .get("/api/notifications/my")
      .then((res) => {
        if (cancelled) return;
        setNotifications(res.data?.notifications || []);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err);
        setNotifications([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [reloadToken]);

  return (
    <DashboardChildPageTemplate
      title="Notifications"
      desc="Announcements sent to you by administrators and your department."
      width="max-w-3xl"
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-xs text-[var(--text-muted)]" aria-live="polite">
            <Bell size={14} aria-hidden="true" />
            {loading
              ? "Loading notifications…"
              : `${notifications.length} notification${notifications.length === 1 ? "" : "s"}`}
          </p>
          <button
            type="button"
            className="ui-btn ui-btn-secondary ui-btn-sm"
            onClick={() => setReloadToken((token) => token + 1)}
            disabled={loading}
          >
            <RefreshCw size={13} aria-hidden="true" /> Refresh
          </button>
        </div>

        {loading ? (
          <div className="ui-card">
            <LoadingState label="Loading notifications…" variant="skeleton" rows={3} />
          </div>
        ) : error ? (
          <div className="ui-card">
            <ErrorState
              message={getApiErrorMessage(error, "Notifications could not be loaded.")}
              onRetry={() => setReloadToken((token) => token + 1)}
            />
          </div>
        ) : notifications.length === 0 ? (
          <div className="ui-card">
            <EmptyState
              title="No notifications"
              description="You are all caught up. Announcements appear here when an administrator or your department sends one."
            />
          </div>
        ) : (
          <ul className="space-y-2">
            {notifications.map((notification, index) => {
              const created = notification.created_at ? new Date(notification.created_at) : null;
              const validDate = created && !Number.isNaN(created.getTime());

              return (
                <li key={notification.notification_id || notification.id || `${index}`}>
                  <NotificationMessage
                    title={notification.title}
                    message={notification.message}
                    sender={notification.sender_name || "System"}
                    senderRole={notification.sender_role || ""}
                    date={validDate ? created.toLocaleDateString() : ""}
                    time={
                      validDate
                        ? created.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                        : ""
                    }
                  />
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </DashboardChildPageTemplate>
  );
};

export default NotificationPage;
