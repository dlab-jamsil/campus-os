import type { ScheduleSession } from "./api/schedule-mapper";

const DAY = 86_400_000;
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);

/** 캠퍼스 날짜가 속한 주(월–일)의 시작·끝 날짜. */
export const campusWeek = (today: string) => {
  const date = Date.parse(`${today}T00:00:00Z`);
  const weekday = new Date(date).getUTCDay();
  const from = date - (weekday === 0 ? 6 : weekday - 1) * DAY;
  return { from: iso(from), to: iso(from + 6 * DAY) };
};

export type ScheduleExceptionKind = "makeup" | "cancelled";
export type ScheduleException = { kind: ScheduleExceptionKind; session: ScheduleSession };

/**
 * 보강·휴강 탭 읽기 모델: 이번 주 보강 회차와 휴강(취소)된 회차를 날짜·시간순으로 모은다.
 * 취소된 보강은 휴강으로 묶는다. 회차 상세에서 권한에 따라 취소·복원한다.
 */
export const weekScheduleExceptions = (sessions: ScheduleSession[], today: string) => {
  const week = campusWeek(today);
  const items: ScheduleException[] = sessions
    .filter((session) => session.date >= week.from && session.date <= week.to)
    .filter((session) => session.type === "makeup" || session.status === "cancelled")
    .map((session) => ({ kind: session.status === "cancelled" ? "cancelled" as const : "makeup" as const, session }))
    .sort((a, b) => a.session.date.localeCompare(b.session.date) || a.session.startsAt.localeCompare(b.session.startsAt)
      || a.session.className.localeCompare(b.session.className, "ko"));
  return { week, items };
};
