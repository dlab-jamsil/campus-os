import type { AcademicSemester } from "./api/schedule-repository";

const DAY = 86_400_000;
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);

/** Every weekday completes weekCount teaching sessions; exclusions postpone that weekday. */
export function semesterScheduleWindow(semester: AcademicSemester) {
  const start = Date.parse(`${semester.startDate}T00:00:00Z`);
  const excluded = new Set(semester.excludedDates);
  let end = start;
  for (let weekday = 0; weekday < 7; weekday += 1) {
    let date = start + weekday * DAY;
    let completed = 0;
    while (completed < semester.weekCount) {
      if (!excluded.has(iso(date))) completed += 1;
      if (completed < semester.weekCount) date += 7 * DAY;
    }
    end = Math.max(end, date);
  }
  return { from: semester.startDate, to: iso(end) };
}

/** Inclusive ranges have no gap and stay below the API's 93-day difference limit. */
export function scheduleRequestWindows(from: string, to: string) {
  const end = Date.parse(`${to}T00:00:00Z`);
  const windows: { from: string; to: string }[] = [];
  for (let start = Date.parse(`${from}T00:00:00Z`); start <= end;) {
    const nextEnd = Math.min(start + 92 * DAY, end);
    windows.push({ from: iso(start), to: iso(nextEnd) });
    start = nextEnd + DAY;
  }
  return windows;
}
