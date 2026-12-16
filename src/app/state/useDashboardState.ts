import { useCallback, useEffect, useRef, useState } from "react";
import { createAnnouncement, updateAnnouncement, getAnnouncements, getDashboard, getNotifications, markNotificationRead, type Announcement, type CreateAnnouncementInput, type Dashboard, type NotificationPage } from "../../entities/dashboard/api/dashboard-repository";
import type { AuthenticatedRequester } from "../../entities/schedule/api/schedule-repository";

import { useDashboardToday } from "./useDashboardToday";
import type { AttendanceRequester } from "../../entities/attendance/api/attendance-repository";

const emptyNotifications: NotificationPage = { items: [], page: 0, size: 20, totalElements: 0, totalPages: 0, unreadCount: 0 };
const asError = (cause: unknown) => cause instanceof Error ? cause : new Error("대시보드 정보를 불러오지 못했습니다.");

type DashboardAccess = {
  includeAnnouncements: boolean;
  pageRequester: AuthenticatedRequester | null;
  notificationRequester: AuthenticatedRequester | null;
  scopeKey: string | null;
};

export function useDashboardState({ includeAnnouncements, pageRequester, notificationRequester, scopeKey }: DashboardAccess, attendanceRequester: AttendanceRequester | null) {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [notifications, setNotifications] = useState(emptyNotifications);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [announcementError, setAnnouncementError] = useState<Error | null>(null);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [notificationError, setNotificationError] = useState<Error | null>(null);
  const [announcementLoading, setAnnouncementLoading] = useState(false);
  const [announcementRetryKey, setAnnouncementRetryKey] = useState(0);
  const announcementRequest = useRef<AbortController | null>(null);
  const retryAnnouncements = useCallback(() => setAnnouncementRetryKey((value) => value + 1), []);
  const [retryKey, setRetryKey] = useState(0);
  const [pendingId, setPendingId] = useState<number | null>(null);
  const [announcementPending, setAnnouncementPending] = useState(false);
  const retry = useCallback(() => setRetryKey((value) => value + 1), []);

  const today = useDashboardToday(Boolean(pageRequester && scopeKey), dashboard?.role === "ADMIN" || dashboard?.role === "STAFF" ? attendanceRequester : null, retryKey, scopeKey);

  useEffect(() => {
    setDashboard(null);
    setError(null);
    if (!pageRequester || !scopeKey) { setIsLoading(false); return; }
    const controller = new AbortController();
    setIsLoading(true);
    getDashboard(pageRequester, controller.signal)
      .then(next => { if (!controller.signal.aborted) setDashboard(next); })
      .catch(cause => { if (!controller.signal.aborted) setError(asError(cause)); })
      .finally(() => { if (!controller.signal.aborted) setIsLoading(false); });
    return () => controller.abort();
  }, [pageRequester, retryKey, scopeKey, today.date]);

  useEffect(() => {
    setAnnouncements([]);
    setAnnouncementError(null);
    setAnnouncementPending(false);
    if (!includeAnnouncements || !pageRequester || !scopeKey) { setAnnouncementLoading(false); return; }
    const controller = new AbortController();
    announcementRequest.current = controller;
    setAnnouncementLoading(true);
    getAnnouncements(pageRequester, controller.signal)
      .then(items => { if (!controller.signal.aborted) setAnnouncements(items); })
      .catch(cause => { if (!controller.signal.aborted) setAnnouncementError(asError(cause)); })
      .finally(() => { if (!controller.signal.aborted) setAnnouncementLoading(false); });
    return () => { controller.abort(); announcementRequest.current = null; };
  }, [includeAnnouncements, pageRequester, announcementRetryKey, scopeKey]);

  useEffect(() => {
    if (!notificationRequester || !scopeKey) { setNotifications(emptyNotifications); setNotificationError(null); return; }
    const controller = new AbortController();
    setNotificationError(null);
    getNotifications(notificationRequester, unreadOnly, controller.signal)
      .then((next) => { if (!controller.signal.aborted) setNotifications(next); })
      .catch((cause) => { if (!controller.signal.aborted) setNotificationError(asError(cause)); });
    return () => controller.abort();
  }, [notificationRequester, scopeKey, unreadOnly]);

  const markRead = useCallback(async (id: number) => {
    if (!notificationRequester) return;
    setPendingId(id);
    try {
      const saved = await markNotificationRead(notificationRequester, id);
      setNotifications((current) => ({ ...current,
        items: unreadOnly ? current.items.filter((item) => item.id !== id) : current.items.map((item) => item.id === id ? saved : item),
        unreadCount: Math.max(0, current.unreadCount - (current.items.find((item) => item.id === id)?.readAt ? 0 : 1)),
      }));
    } catch (cause) { setNotificationError(asError(cause)); throw cause; }
    finally { setPendingId(null); }
  }, [notificationRequester, unreadOnly]);

  const saveAnnouncement = useCallback(async (input: CreateAnnouncementInput, id?: number) => {
    const request = announcementRequest.current;
    if (!pageRequester || !request) throw new Error("로그인이 필요합니다.");
    setAnnouncementPending(true);
    try {
      const saved = id === undefined ? await createAnnouncement(pageRequester, input) : await updateAnnouncement(pageRequester, id, input);
      if (!request.signal.aborted) setAnnouncements((current) => [saved, ...current.filter(item => item.id !== saved.id)].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.publishedAt.localeCompare(a.publishedAt)));
      return saved;
    } finally { if (!request.signal.aborted) setAnnouncementPending(false); }
  }, [pageRequester]);

  return { query: { today, data: dashboard, announcements, announcementError, announcementLoading, retryAnnouncements, notifications, notificationError, unreadOnly, isLoading, error, retry, setUnreadOnly }, commands: {
    saveAnnouncement: { execute: saveAnnouncement, isPending: announcementPending, error: null },
    markRead: { execute: markRead, isPending: pendingId !== null, pendingId, error: null },
  } };
}
