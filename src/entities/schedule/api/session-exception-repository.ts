import { ApiError, isApiError } from "../../../shared/api/api-error";
import type { AuthenticatedRequester, ScheduleClass, UpdateTodaySessionInput } from "./schedule-repository";
import { updateTodaySession } from "./schedule-repository";

type SessionVersion = { classId: string; sessionId: string; version: number; classVersion: number };
export type SessionExceptionInput =
  | ({ kind: "cancel" | "restore"; reason?: string } & SessionVersion)
  | ({ kind: "once" } & UpdateTodaySessionInput)
  | { kind: "remaining"; classId: string; effectiveFrom: string; dayOfWeek: ScheduleClass["dayOfWeek"]; startTime: string; room: string | null; version: number }
  | { kind: "makeup"; classId: string; date: string; startsAt: string; endsAt: string; room: string | null; reason: string; originalSessionId?: string; classVersion: number };

const messages: Record<string, string> = {
  SESSION_NOT_EDITABLE: "지난 회차나 폐강한 반은 변경할 수 없습니다. 회차 상태와 학생 배정을 확인해 주세요.",
  SESSION_ATTENDANCE_RECORDED: "출결이 기록되었거나 완료된 회차는 휴강하거나 날짜를 바꿀 수 없습니다.",
  SESSION_HAS_MAKEUP_BOOKINGS: "이 회차에 예약된 학생 보강이 있습니다. 보강 예약을 먼저 확인해 주세요.",
  SCHEDULE_EFFECTIVE_FROM_INVALID: "적용 시작일은 오늘 이후의 학기 내 날짜로 선택해 주세요.",
  SCHEDULE_FROM_NO_SESSIONS: "선택한 날짜 이후에 변경할 정규 회차가 없습니다.",
  SCHEDULE_OUTSIDE_SEMESTER: "변경한 일정이 학기 기간을 벗어납니다. 날짜와 요일을 다시 선택해 주세요.",
  SESSION_VERSION_CONFLICT: "다른 사용자가 회차를 수정했습니다. 최신 시간표를 불러온 뒤 다시 확인해 주세요.",
  ACADEMIC_CLASS_VERSION_CONFLICT: "다른 사용자가 반을 수정했습니다. 최신 시간표를 불러온 뒤 다시 확인해 주세요.",
};

export async function changeSessionException(requester: AuthenticatedRequester, input: SessionExceptionInput) {
  const { kind, classId } = input;
  if (!/^\d+$/.test(classId)) throw new Error("반 정보를 확인해 주세요.");
  const base = `/v1/academic/classes/${classId}`;
  try {
    if (kind === "once") {
      const { sessionId, date, startsAt, endsAt, roomOverride, version, classVersion } = input;
      return await updateTodaySession(requester, { classId, sessionId, date, startsAt, endsAt, roomOverride, version, classVersion });
    }
    if (kind === "remaining") {
      const { effectiveFrom, dayOfWeek, startTime, room, version } = input;
      await requester.request(`${base}/schedule-from`, { method: "PUT", body: { effectiveFrom, dayOfWeek, startTime, room, version } });
    } else if (kind === "makeup") {
      const { date, startsAt, endsAt, room, reason, originalSessionId, classVersion } = input;
      await requester.request(`${base}/makeup-sessions`, { method: "POST", body: { date, startsAt, endsAt, room, reason, originalSessionId: originalSessionId ? Number(originalSessionId) : undefined, classVersion } });
    } else {
      const { sessionId, version, classVersion } = input;
      if (!/^\d+$/.test(sessionId)) throw new Error("회차 정보를 확인해 주세요.");
      await requester.request(`${base}/sessions/${sessionId}/cancellation`, {
        method: kind === "cancel" ? "POST" : "DELETE", body: { version, classVersion, ...(kind === "cancel" ? { reason: input.reason } : {}) },
      });
    }
  } catch (cause) {
    if (!isApiError(cause) || cause.status !== 409) throw cause;
    const details = cause.details;
    const code = details && typeof details === "object" && "code" in details ? String(details.code) : "";
    throw new ApiError({ kind: cause.kind, status: cause.status, details, message: messages[code] ?? "현재 회차 정보로는 변경할 수 없습니다. 최신 시간표를 불러온 뒤 다시 확인해 주세요." });
  }
}
