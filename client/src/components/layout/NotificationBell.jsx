import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Bell,
  Check,
  CheckCheck,
  Inbox,
  Loader2,
  Trash2,
} from 'lucide-react';
import {
  deleteNotificationRequest,
  getUnreadNotificationCountRequest,
  listNotificationsRequest,
  markAllNotificationsReadRequest,
  markNotificationReadRequest,
} from '../../services/notificationService';
import { formatDateTime } from '../../utils/workforceFormatters';

const POLL_INTERVAL_MS = 45000;

const resolveNotificationTarget = (item) => {
  if (
    typeof item?.actionPath === 'string' &&
    item.actionPath.startsWith('/') &&
    !item.actionPath.startsWith('//')
  ) {
    return item.actionPath;
  }
  switch (item?.entityType) {
    case 'leave':
      return '/leaves';
    case 'task':
      return '/tasks';
    case 'project':
      return item.entityId ? `/projects/${item.entityId}` : '/projects/my';
    default:
      return null;
  }
};

function NotificationBell({ userId }) {
  const navigate = useNavigate();
  const containerRef = useRef(null);

  const [open, setOpen] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);

  const refreshUnreadCount = useCallback(async () => {
    if (!userId) return;
    try {
      const count = await getUnreadNotificationCountRequest();
      if (typeof count === 'number') {
        setUnreadCount(count);
      }
    } catch {
      // Suppress transient background polling errors so header chrome never breaks
    }
  }, [userId]);

  const loadNotifications = useCallback(
    async (onlyUnread = unreadOnly) => {
      if (!userId) return;
      setLoading(true);
      setError('');
      try {
        const res = await listNotificationsRequest({
          page: 1,
          limit: 15,
          unreadOnly: onlyUnread ? 'true' : undefined,
        });
        setNotifications(res.data || []);
        if (typeof res.meta?.unreadCount === 'number') {
          setUnreadCount(res.meta.unreadCount);
        }
      } catch (err) {
        setError(err.message || 'Failed to load notifications');
      } finally {
        setLoading(false);
      }
    },
    [userId, unreadOnly]
  );

  useEffect(() => {
    if (!userId) return undefined;
    let mounted = true;

    const pollIfVisible = () => {
      if (!mounted) return;
      if (typeof document !== 'undefined' && document.hidden) return;
      refreshUnreadCount();
    };

    pollIfVisible();
    const timer = window.setInterval(pollIfVisible, POLL_INTERVAL_MS);

    return () => {
      mounted = false;
      window.clearInterval(timer);
    };
  }, [userId, refreshUnreadCount]);

  useEffect(() => {
    if (!open) return undefined;

    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      loadNotifications(unreadOnly);
    }
  };

  const handleFilterToggle = (nextUnreadOnly) => {
    setUnreadOnly(nextUnreadOnly);
    loadNotifications(nextUnreadOnly);
  };

  const handleMarkRead = async (id, event) => {
    if (event) event.stopPropagation();
    setBusyId(id);
    setError('');
    try {
      const res = await markNotificationReadRequest(id);
      setNotifications((prev) =>
        unreadOnly
          ? prev.filter((item) => item.id !== id)
          : prev.map((item) =>
              item.id === id
                ? {
                    ...item,
                    isRead: true,
                    readAt: res.notification?.readAt || new Date().toISOString(),
                  }
                : item
            )
      );
      if (typeof res.unreadCount === 'number') {
        setUnreadCount(res.unreadCount);
      }
    } catch (err) {
      setError(err.message || 'Failed to mark notification as read');
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllRead = async () => {
    setMarkingAll(true);
    setError('');
    try {
      await markAllNotificationsReadRequest();
      setUnreadCount(0);
      setNotifications((prev) =>
        unreadOnly
          ? []
          : prev.map((item) => ({
              ...item,
              isRead: true,
              readAt: item.readAt || new Date().toISOString(),
            }))
      );
    } catch (err) {
      setError(err.message || 'Failed to mark all notifications as read');
    } finally {
      setMarkingAll(false);
    }
  };

  const handleDelete = async (id, event) => {
    if (event) event.stopPropagation();
    setBusyId(id);
    setError('');
    try {
      const res = await deleteNotificationRequest(id);
      setNotifications((prev) => prev.filter((item) => item.id !== id));
      if (typeof res.unreadCount === 'number') {
        setUnreadCount(res.unreadCount);
      }
    } catch (err) {
      setError(err.message || 'Failed to delete notification');
    } finally {
      setBusyId(null);
    }
  };

  const handleOpenEntity = async (item) => {
    const targetPath = resolveNotificationTarget(item);
    if (!item.isRead) {
      await handleMarkRead(item.id);
    }
    if (targetPath) {
      setOpen(false);
      navigate(targetPath);
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : 'Notifications'
        }
        aria-expanded={open}
        aria-haspopup="true"
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span
            data-testid="notification-unread-badge"
            className="absolute -right-1 -top-1 flex min-w-[1.1rem] items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-semibold leading-4 text-white shadow-sm"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div
          role="region"
          aria-label="Notifications panel"
          className="fixed inset-x-3 top-16 z-40 rounded-xl border border-slate-200 bg-white shadow-xl sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                Notifications
              </h2>
              {unreadCount > 0 && (
                <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700">
                  {unreadCount} unread
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleMarkAllRead}
              disabled={unreadCount === 0 || markingAll}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-brand-600 transition hover:bg-brand-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {markingAll ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <CheckCheck className="h-3.5 w-3.5" />
              )}
              <span>Mark all read</span>
            </button>
          </div>

          <div className="flex items-center gap-1 border-b border-slate-100 px-4 py-2">
            <button
              type="button"
              onClick={() => handleFilterToggle(false)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                !unreadOnly
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => handleFilterToggle(true)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                unreadOnly
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Unread
            </button>
          </div>

          <div className="max-h-96 overflow-y-auto">
            {loading ? (
              <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-brand-600" />
                Loading notifications...
              </div>
            ) : error ? (
              <div
                role="alert"
                className="flex flex-col items-center gap-2 px-4 py-8 text-center text-xs text-rose-700"
              >
                <AlertCircle className="h-5 w-5" />
                <p>{error}</p>
                <button
                  type="button"
                  onClick={() => loadNotifications(unreadOnly)}
                  className="rounded-md border border-rose-200 bg-rose-50 px-3 py-1 text-xs font-medium text-rose-700 hover:bg-rose-100"
                >
                  Retry
                </button>
              </div>
            ) : notifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center gap-2 px-4 py-10 text-center text-slate-500">
                <Inbox className="h-6 w-6 text-slate-400" />
                <p className="text-xs font-medium text-slate-700">
                  {unreadOnly
                    ? 'No unread notifications.'
                    : "You're all caught up."}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100">
                {notifications.map((item) => {
                  const target = resolveNotificationTarget(item);
                  const isBusy = busyId === item.id;
                  return (
                    <li
                      key={item.id}
                      className={`transition ${
                        !item.isRead ? 'bg-indigo-50/40' : 'bg-white'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 px-4 py-3 hover:bg-slate-50">
                        <span
                          aria-hidden="true"
                          className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                            !item.isRead ? 'bg-brand-600' : 'bg-slate-200'
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => handleOpenEntity(item)}
                          disabled={!target}
                          className="min-w-0 flex-1 text-left focus:outline-none"
                        >
                          <p
                            className={`text-xs ${
                              !item.isRead
                                ? 'font-semibold text-slate-900'
                                : 'font-medium text-slate-700'
                            }`}
                          >
                            {item.title}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-600">
                            {item.message}
                          </p>
                          <p className="mt-1 text-[11px] text-slate-400">
                            {formatDateTime(item.createdAt)}
                          </p>
                        </button>

                        <div className="flex shrink-0 items-center gap-1">
                          {!item.isRead && (
                            <button
                              type="button"
                              onClick={(e) => handleMarkRead(item.id, e)}
                              disabled={isBusy}
                              title="Mark as read"
                              aria-label={`Mark "${item.title}" as read`}
                              className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-brand-600 disabled:opacity-40"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => handleDelete(item.id, e)}
                            disabled={isBusy}
                            title="Delete notification"
                            aria-label={`Delete "${item.title}"`}
                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default memo(NotificationBell);
