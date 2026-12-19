import { useEffect, useState } from "react";
import { getKioskNotices, type KioskNotice } from "../../entities/dashboard/api/dashboard-repository";
import type { AuthenticatedRequester } from "../../entities/schedule/api/schedule-repository";

export function useKioskNotices(service: AuthenticatedRequester | null) {
  const [notices, setNotices] = useState<KioskNotice[]>([]);
  useEffect(() => {
    setNotices([]);
    if (!service) return;
    let pending: AbortController | undefined;
    const refresh = () => {
      pending?.abort();
      const request = new AbortController();
      pending = request;
      getKioskNotices(service, request.signal).then(items => {
        if (!request.signal.aborted) setNotices(items.filter(item => Date.parse(item.expiresAt) > Date.now()));
      }).catch(() => { if (!request.signal.aborted) setNotices([]); });
    };
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      pending?.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [service]);
  useEffect(() => {
    if (!notices.length) return;
    const end = Math.min(...notices.map(item => Date.parse(item.expiresAt)));
    if (end - Date.now() > 86_400_000) return;
    const timer = window.setTimeout(() => setNotices(items => items.filter(item => Date.parse(item.expiresAt) > Date.now())), end - Date.now());
    return () => window.clearTimeout(timer);
  }, [notices]);
  return notices;
}
