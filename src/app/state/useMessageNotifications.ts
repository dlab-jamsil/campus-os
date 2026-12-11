import { useCallback, useEffect, useRef, useState } from "react";
import type { MessageRequester } from "../../entities/messages/api/message-repository";
import { getAttendanceNotifications, getMessageStatusSummary, saveAttendanceNotifications } from "../../entities/messages/api/notification-repository";
import type { AttendanceNotificationSettings, MessageStatusSummary } from "../../entities/messages/notification-models";

export function useMessageNotifications(requester: MessageRequester | null, scopeKey: string | null, settingsRequester: MessageRequester | null) {
  const [summary, setSummary] = useState<MessageStatusSummary | null>(null);
  const [summaryError, setSummaryError] = useState<Error | null>(null);
  const [data, setData] = useState<AttendanceNotificationSettings | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [isPending, setPending] = useState(false);
  const [revision, setRevision] = useState(0);
  const [settingsRevision, setSettingsRevision] = useState(0);
  const retrySettings = useCallback(() => setSettingsRevision(value => value + 1), []);
  const generation = useRef(0);
  const retry = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    setSummary(null); setSummaryError(null);
    if (!requester || !scopeKey) return;
    const controller = new AbortController();
    const load = () => { void getMessageStatusSummary(requester, controller.signal).then(value => { if (!controller.signal.aborted) { setSummary(value); setSummaryError(null); } }).catch((cause: unknown) => { if (!controller.signal.aborted) { setSummary(null); setSummaryError(cause instanceof Error ? cause : new Error("발송 상태를 불러오지 못했습니다.")); } }); };
    load(); const timer = window.setInterval(load, 30_000);
    window.addEventListener("focus", load);
    return () => { controller.abort(); window.clearInterval(timer); window.removeEventListener("focus", load); };
  }, [requester, scopeKey, revision]);
  useEffect(() => {
    generation.current++; setData(null); setError(null); setPending(false);
    if (!settingsRequester || !scopeKey) return;
    const controller = new AbortController();
    void getAttendanceNotifications(settingsRequester, controller.signal).then(value => { if (!controller.signal.aborted) setData(value); }).catch((cause: unknown) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause : new Error("출석 알림 설정을 불러오지 못했습니다.")); });
    return () => { generation.current++; controller.abort(); };
  }, [settingsRequester, scopeKey, settingsRevision]);
  const save = async (input: AttendanceNotificationSettings) => {
    if (!settingsRequester || isPending) throw new Error("관리자만 출석 알림을 저장할 수 있습니다.");
    const current = generation.current; setPending(true); setError(null);
    try { const saved = await saveAttendanceNotifications(settingsRequester, input); if (current === generation.current) setData(saved); }
    catch (cause) { if (current === generation.current) setError(cause instanceof Error ? cause : new Error("저장하지 못했습니다.")); throw cause; }
    finally { if (current === generation.current) setPending(false); }
  };
  return { summary, summaryError, retry, attendance: { data, error, isPending, retry: retrySettings, save } };
}
