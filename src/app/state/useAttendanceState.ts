import { useMakeupSelectionState } from "./useMakeupSelectionState";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AttendanceRow, MakeupRow } from "../../entities/models";
import { getKoreaDateTimeParts } from "../../shared/lib/korea-date";
import { retryMessageDelivery } from "../../entities/messages/api/message-repository";
import { checkoutAttendance, isAttendanceConflict, changeAttendance, changeAttendanceBatch, getTodayAttendance, type AttendanceBatchResult, type AttendanceRequester, type TodayAttendanceResult } from "../../entities/attendance/api/attendance-repository";
import { completeMakeup, getMakeups, requestMakeupNotice, scheduleMakeup, skipMakeup } from "../../entities/attendance/api/makeup-repository";
import { cancelPlannedAbsence, createPlannedAbsence, isPlannedAbsenceConflict } from "../../entities/attendance/api/planned-absence-repository";
import { getPrimaryGuardianPhone } from "../../entities/student/api/student-directory-repository";
import { isApiError } from "../../shared/api/api-error";
import { useAsyncCommand } from "./async-command";

type AttendanceInput = Pick<AttendanceRow, "student" | "grade" | "course" | "teacher" | "scheduledAt" | "status" | "version">
  & Partial<Pick<AttendanceRow, "enrollmentId" | "sessionId" | "studentId">>;

const initialSummary: TodayAttendanceResult["summary"] = {
  totalCount: 0,
  checkedCount: 0,
  lateCount: 0,
  notArrivedCount: 0,
  absentCount: 0,
  smsAttentionCount: 0,
};
export type { AttendanceBatchResult } from "../../entities/attendance/api/attendance-repository";

export function useAttendanceState(onNotify: (message: string) => void, requester: AttendanceRequester | null) {
  const [attendanceRows, setAttendanceRows] = useState<AttendanceRow[]>([]);
  const [makeupRows, setMakeupRows] = useState<MakeupRow[]>([]);
  const [date, setDate] = useState(getKoreaDateTimeParts().date);
  const [summary, setSummary] = useState(initialSummary);
  const [attendanceLoading, setAttendanceLoading] = useState(false);
  const [makeupLoading, setMakeupLoading] = useState(false);
  const [attendanceError, setAttendanceError] = useState<Error | null>(null);
  const [makeupError, setMakeupError] = useState<Error | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [pendingKeys, setPendingKeys] = useState<string[]>([]);
  const pendingKeysRef = useRef(new Set<string>());
  const dateRef = useRef(date);
  const requestGenerationRef = useRef(0);

  const load = useCallback(async (targetDate: string, generation: number, signal?: AbortSignal) => {
    if (!requester) return null;
    const result = await getTodayAttendance(requester, { date: targetDate, signal });
    if (!signal?.aborted && dateRef.current === targetDate && requestGenerationRef.current === generation) {
      setAttendanceRows(result.rows);
      setSummary(result.summary);
    }
    return result;
  }, [requester]);

  const refreshConflict = async (cause: unknown, targetDate: string) => {
    if (!isAttendanceConflict(cause) || dateRef.current !== targetDate) return;
    const generation = ++requestGenerationRef.current;
    setAttendanceLoading(true);
    try {
      await load(targetDate, generation);
    } catch (refreshError) {
      if (dateRef.current === targetDate && requestGenerationRef.current === generation) {
        setAttendanceError(refreshError instanceof Error ? refreshError : new Error("최신 출결을 불러오지 못했습니다."));
      }
    } finally {
      if (dateRef.current === targetDate) setAttendanceLoading(false);
    }
  };

  const selectDate = useCallback((nextDate: string) => {
    if (!nextDate || nextDate === dateRef.current) return;
    dateRef.current = nextDate;
    requestGenerationRef.current += 1;
    setDate(nextDate);
  }, []);

  useEffect(() => {
    if (!requester) {
      requestGenerationRef.current += 1;
      setAttendanceRows([]);
      setSummary(initialSummary);
      setAttendanceError(null);
      setAttendanceLoading(false);
      return;
    }
    const controller = new AbortController();
    const generation = ++requestGenerationRef.current;
    setAttendanceRows([]);
    setAttendanceError(null);
    setAttendanceLoading(true);
    load(date, generation, controller.signal)
      .catch((cause: unknown) => {
        if (isApiError(cause) && cause.kind === "aborted") return;
        if (dateRef.current === date && requestGenerationRef.current === generation) {
          setAttendanceError(cause instanceof Error ? cause : new Error("오늘 출결을 불러오지 못했습니다."));
        }
      })
      .finally(() => {
        // 다른 행의 저장이 조회 결과를 대체해도 전체 로딩은 이 effect가 종료한다.
        if (!controller.signal.aborted && dateRef.current === date) setAttendanceLoading(false);
      });
    return () => controller.abort();
  }, [date, load, retryKey, requester]);

  useEffect(() => {
    if (!requester || attendanceLoading || pendingKeys.length) return;
    const pending = attendanceRows.some(row => [row.attendanceNotice, row.departureNotice]
      .some(notice => notice?.status === "PENDING" || notice?.status === "SENDING"));
    if (!pending) return;
    const controller = new AbortController();
    const generation = requestGenerationRef.current;
    const refresh = () => {
      if (document.hidden || controller.signal.aborted || pendingKeysRef.current.size) return;
      void load(date, generation, controller.signal).catch(() => {
        if (!controller.signal.aborted && generation === requestGenerationRef.current) {
          onNotify("알림 상태를 갱신하지 못했습니다. 출결을 다시 불러와 주세요.");
        }
      });
    };
    const timer = window.setTimeout(refresh, 5000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [attendanceLoading, attendanceRows, date, load, onNotify, pendingKeys, requester]);

  useEffect(() => {
    if (!requester) {
      setMakeupRows([]);
      setMakeupError(null);
      setMakeupLoading(false);
      return;
    }
    let active = true;
    setMakeupRows([]);
    setMakeupError(null);
    setMakeupLoading(true);
    getMakeups(requester)
      .then((result) => { if (active) setMakeupRows(result.rows); })
      .catch((cause: unknown) => { if (active) setMakeupError(cause instanceof Error ? cause : new Error("보강 목록을 불러오지 못했습니다.")); })
      .finally(() => { if (active) setMakeupLoading(false); });
    return () => { active = false; };
  }, [requester, retryKey]);

  const processNotice = useAsyncCommand(async ({ row, deliveryId }: { row: AttendanceRow; deliveryId?: string }) => {
    if (!requester) throw new Error("출결을 다시 불러와 주세요.");
    const key = row.enrollmentId + ":" + row.sessionId;
    if (pendingKeysRef.current.has(key)) throw new Error("처리 중입니다.");
    pendingKeysRef.current.add(key);
    setPendingKeys([...pendingKeysRef.current]);
    const mutationDate = dateRef.current;
    try {
      if (deliveryId) await retryMessageDelivery(requester, deliveryId);
      else await checkoutAttendance(requester, row);
    } finally {
      pendingKeysRef.current.delete(key);
      setPendingKeys([...pendingKeysRef.current]);
      if (dateRef.current === mutationDate) setRetryKey((previous) => previous + 1);
    }
  });

  const setClassAttendance = useAsyncCommand(async (input: AttendanceInput) => {
    if (requester) {
      if (!input.enrollmentId || !input.sessionId) throw new Error("출결 변경 식별자를 확인할 수 없습니다.");
      const key = `${input.enrollmentId}:${input.sessionId}`;
      if (pendingKeysRef.current.has(key)) throw new Error("이미 출결을 저장하고 있습니다.");
      pendingKeysRef.current.add(key);
      setPendingKeys([...pendingKeysRef.current]);
      setAttendanceError(null);
      const mutationDate = dateRef.current;
      try {
        await changeAttendance(requester, {
          enrollmentId: input.enrollmentId,
          sessionId: input.sessionId,
          status: input.status,
          expectedVersion: input.version,
        });
        if (dateRef.current !== mutationDate) {
          onNotify(`${input.student} 학생을 ${input.status}으로 기록했어요.`);
          return;
        }
        const generation = ++requestGenerationRef.current;
        let refreshed: TodayAttendanceResult | null = null;
        try {
          refreshed = await load(mutationDate, generation);
        } catch (cause) {
          const nextError = cause instanceof Error ? cause : new Error("저장된 출결을 다시 불러오지 못했습니다.");
          if (dateRef.current === mutationDate && requestGenerationRef.current === generation) setAttendanceError(nextError);
          onNotify(`${input.student} 출결은 저장했어요. 최신 출결과 문자 상태를 다시 확인해 주세요.`);
          return;
        }
        const saved = refreshed?.rows.find((item) => item.enrollmentId === input.enrollmentId && item.sessionId === input.sessionId);
        if (saved?.smsStatus === "발송 실패") {
          onNotify(`${input.student} 출결은 저장했어요. 출석 문자 발송 여부를 확인해 주세요.`);
        } else if (saved?.smsStatus === "대기") {
          onNotify(`${input.student} 출결은 저장했어요. 출석 문자는 발송 대기 중이에요.`);
        } else {
          onNotify(`${input.student} 학생을 ${input.status}으로 기록했어요.`);
        }
      } catch (cause) {
        await refreshConflict(cause, mutationDate);
        throw cause;
      } finally {
        pendingKeysRef.current.delete(key);
        setPendingKeys([...pendingKeysRef.current]);
      }
      return;
    }
    throw new Error("출결 API에 연결된 계정에서만 출결을 저장할 수 있습니다.");
  });
  const setAttendanceBatch = useAsyncCommand(async ({ rows, status }: { rows: AttendanceRow[]; status: AttendanceRow["status"] }): Promise<AttendanceBatchResult> => {
    if (!requester) throw new Error("출결 API에 연결된 계정에서만 출결을 저장할 수 있습니다.");
    const targets = rows.filter((row) => row.enrollmentId && row.sessionId && row.status !== status);
    if (targets.length === 0) return { changedCount: 0, unchangedCount: 0 };
    const keys = targets.map((row) => `${row.enrollmentId}:${row.sessionId}`);
    if (keys.some((key) => pendingKeysRef.current.has(key))) throw new Error("이미 출결을 저장하고 있는 학생이 있습니다.");
    keys.forEach((key) => pendingKeysRef.current.add(key));
    setPendingKeys([...pendingKeysRef.current]);
    setAttendanceError(null);
    const mutationDate = dateRef.current;
    try {
      const saved = await changeAttendanceBatch(requester, {
        items: targets.map((row) => ({ enrollmentId: row.enrollmentId!, sessionId: row.sessionId!, expectedVersion: row.version })),
        status,
      });
      if (dateRef.current === mutationDate) {
        const generation = ++requestGenerationRef.current;
        try {
          await load(mutationDate, generation);
        } catch (cause) {
          if (dateRef.current === mutationDate && requestGenerationRef.current === generation) {
            setAttendanceError(cause instanceof Error ? cause : new Error("저장된 출결을 다시 불러오지 못했습니다."));
          }
        }
      }
      if (status === "결석" || targets.some((row) => row.status === "결석")) {
        getMakeups(requester).then((result) => setMakeupRows(result.rows)).catch(() => undefined);
      }
      return { changedCount: saved.changedCount, unchangedCount: saved.unchangedCount };
    } catch (cause) {
      await refreshConflict(cause, mutationDate);
      throw cause;
    } finally {
      keys.forEach((key) => pendingKeysRef.current.delete(key));
      setPendingKeys([...pendingKeysRef.current]);
    }
  });
  // 결석 예정은 출결 상태를 바꾸지 않는다. 저장 뒤 같은 날짜 명단을 다시 불러와 서버가 붙인 결석 예정을 그대로 보여 준다.
  const runPlannedAbsence = async <T,>(row: AttendanceRow, mutate: (requester: AttendanceRequester) => Promise<T>) => {
    if (!requester) throw new Error("출결 API에 연결된 계정에서만 결석 예정을 저장할 수 있습니다.");
    if (!row.enrollmentId || !row.sessionId) throw new Error("결석 예정 대상 수업을 확인할 수 없습니다.");
    const key = `${row.enrollmentId}:${row.sessionId}`;
    if (pendingKeysRef.current.has(key)) throw new Error("이 학생의 출결을 저장하고 있습니다.");
    pendingKeysRef.current.add(key);
    setPendingKeys([...pendingKeysRef.current]);
    const mutationDate = dateRef.current;
    // 명단을 비우지 않고 다시 불러와 펼친 상세와 입력한 사유가 그대로 남게 한다.
    const reload = async () => {
      if (dateRef.current !== mutationDate) return;
      const generation = ++requestGenerationRef.current;
      try {
        await load(mutationDate, generation);
      } catch (cause) {
        if (dateRef.current === mutationDate && requestGenerationRef.current === generation) {
          setAttendanceError(cause instanceof Error ? cause : new Error("최신 출결을 다시 불러오지 못했습니다."));
        }
      }
    };
    try {
      const result = await mutate(requester);
      await reload();
      return result;
    } catch (cause) {
      if (isPlannedAbsenceConflict(cause)) await reload();
      throw cause;
    } finally {
      pendingKeysRef.current.delete(key);
      setPendingKeys([...pendingKeysRef.current]);
    }
  };
  const planAbsence = useAsyncCommand(({ row, reason }: { row: AttendanceRow; reason: string }) =>
    runPlannedAbsence(row, (r) => createPlannedAbsence(r, { enrollmentId: row.enrollmentId!, sessionId: row.sessionId!, reason })));
  const cancelAbsencePlan = useAsyncCommand((row: AttendanceRow) =>
    runPlannedAbsence(row, (r) => {
      if (!row.plannedAbsence) throw new Error("취소할 결석 예정이 없습니다.");
      return cancelPlannedAbsence(r, row.plannedAbsence);
    }));
  const saveMakeup = useAsyncCommand(async (updated: MakeupRow) => {
    if (requester) {
      const current = makeupRows.find((row) => row.id === updated.id);
      if (!current || current.version === undefined) throw new Error("최신 보강 정보를 확인할 수 없습니다.");
      let saved: MakeupRow;
      if (updated.status === "보강 안 함") saved = await skipMakeup(requester, current);
      else if (updated.status === "완료") saved = await completeMakeup(requester, current);
      else {
        saved = await scheduleMakeup(requester, { ...updated, version: current.version });
        if (updated.notice === "안내 대기") saved = await requestMakeupNotice(requester, saved);
      }
      setMakeupRows((rows) => rows.map((row) => row.id === saved.id ? saved : row));
      return;
    }
    throw new Error("보강 API에 연결된 계정에서만 보강을 저장할 수 있습니다.");
  });

  const revealGuardianPhone = useCallback(async (studentId: string) => {
    if (!requester) throw new Error("출결 권한이 있는 계정에서만 연락처를 볼 수 있습니다.");
    return getPrimaryGuardianPhone(requester, studentId);
  }, [requester]);

  const refreshMakeups = useCallback(() => setRetryKey((key) => key + 1), []);
  const selection = useMakeupSelectionState(requester, refreshMakeups);

  return {
    selection,
    query: {
      data: { attendanceRows, makeupRows, date, summary, pendingKeys },
      isLoading: attendanceLoading || makeupLoading,
      error: attendanceError ?? makeupError,
      attendanceError,
      makeupError,
      retry: () => setRetryKey((key) => key + 1),
      setDate: selectDate,
    },
    commands: { processNotice, setAttendanceBatch, setClassAttendance, saveMakeup, planAbsence, cancelAbsencePlan },
    revealGuardianPhone,
  };
}
