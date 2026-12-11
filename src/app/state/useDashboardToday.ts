import { useCallback, useEffect, useRef, useState } from "react";
import { getTodayAttendance, type AttendanceRequester } from "../../entities/attendance/api/attendance-repository";
import { classifyContactTaskFailure, completeContactTask, getContactTaskHistory, type ContactCompletionResult, type ContactTaskCompletionInput } from "../../entities/contact-task/api/contact-task-repository";
import type { AttendanceRow } from "../../entities/models";
import { getKoreaDateTimeParts } from "../../shared/lib/korea-date";

// The home clock and roster must never change the attendance screen's selected date.
export function useDashboardToday(active: boolean, requester: AttendanceRequester | null, retryKey: number, scopeKey: string | null) {
  const [now, setNow] = useState(getKoreaDateTimeParts);
  const [rows, setRows] = useState<AttendanceRow[]>([]);
  const [error, setError] = useState<Error | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const generation = useRef(0);
  useEffect(() => {
    if (!active) return;
    setNow(getKoreaDateTimeParts());
    const timer = window.setInterval(() => setNow(getKoreaDateTimeParts()), 60_000);
    return () => window.clearInterval(timer);
  }, [active]);
  useEffect(() => {
    generation.current += 1;
    setRows([]);
    setError(null);
    setIsRefreshing(false);
    if (!active || !requester) { setIsLoading(false); return; }
    const controller = new AbortController();
    setIsLoading(true);
    getTodayAttendance(requester, { date: now.date, signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setRows(result.rows); })
      .catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause : new Error("오늘 출결을 불러오지 못했습니다.")); })
      .finally(() => { if (!controller.signal.aborted) setIsLoading(false); });
    return () => controller.abort();
  }, [active, requester, now.date, retryKey, scopeKey]);

  // 저장 뒤에는 목록을 비우지 않고 서버 명단으로 다시 맞춘다. 재조회가 실패하면 저장 결과는 그대로 두고 오류만 알린다.
  const refresh = useCallback(async () => {
    if (!requester) return false;
    const current = generation.current;
    setIsRefreshing(true);
    try {
      const result = await getTodayAttendance(requester, { date: now.date });
      if (current === generation.current) setRows(result.rows);
      return true;
    } catch {
      return false;
    } finally {
      if (current === generation.current) setIsRefreshing(false);
    }
  }, [requester, now.date]);

  const completeContact = useCallback(async (input: ContactTaskCompletionInput): Promise<ContactCompletionResult> => {
    if (!requester) return { ok: false, failure: "rejected", refreshed: false };
    const current = generation.current;
    try {
      const task = await completeContactTask(requester, input);
      if (current === generation.current) setRows((items) => items.map((row) => row.contactTask?.id === task.id ? { ...row, contactTask: task } : row));
      return { ok: true, task, refreshed: await refresh() };
    } catch (cause) {
      const failure = classifyContactTaskFailure(cause);
      // 충돌·대상 아님은 서버 상태가 바뀐 것이므로 최신 명단을 다시 받는다. 결과 미확인은 같은 키로 다시 보내게 둔다.
      const refreshed = failure === "conflict" || failure === "not-target" ? await refresh() : false;
      return { ok: false, failure, refreshed };
    }
  }, [requester, refresh]);

  const loadContactHistory = useCallback(async (taskId: string, signal?: AbortSignal) => {
    if (!requester) throw new Error("연락 이력을 불러올 수 없습니다.");
    return getContactTaskHistory(requester, taskId, signal);
  }, [requester]);

  return { now, date: now.date, rows, error, isLoading, isRefreshing, completeContact, loadContactHistory };
}
