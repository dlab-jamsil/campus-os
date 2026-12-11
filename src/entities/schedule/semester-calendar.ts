import type { SemesterCalendarEvent } from "./api/schedule-dto";
import type { AcademicSemester } from "./api/schedule-repository";

export type CalendarEntry = SemesterCalendarEvent | { date: string; kind: "HOLIDAY"; title: string };
export const eventLabels = { HOLIDAY: "휴강", CONTEST: "대회", CERTIFICATION: "자격증 시험" } as const;
export const entryKey = ({ date, kind, title }: CalendarEntry) => JSON.stringify([date, kind, title]);

export function calendarEntries(semester?: AcademicSemester): CalendarEntry[] {
  if (!semester) return [];
  return [
    ...semester.excludedDates.map((date) => ({ date, kind: "HOLIDAY" as const, title: "학기 전체 휴강" })),
    ...(semester.calendarEvents ?? []).slice().sort((a, b) => a.title.localeCompare(b.title, "ko")),
  ];
}
