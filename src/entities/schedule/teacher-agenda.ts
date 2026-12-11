import type { AcademicSemester } from "./api/schedule-repository";

export type TeacherAgendaDate = { iso: string; date: string; week: string; breakWeek: boolean };

export function teacherAgendaDates(semester: AcademicSemester | undefined, classes: { date: string }[]): TeacherAgendaDate[] {
  if (!semester) return [];
  const dates = new Set(classes.map((item) => item.date));
  const teachingDays = new Set(classes.map((item) => new Date(`${item.date}T12:00:00Z`).getUTCDay()));
  semester.excludedDates.forEach((date) => {
    if (teachingDays.has(new Date(`${date}T12:00:00Z`).getUTCDay())) dates.add(date);
  });
  return [...dates].sort().map((iso) => {
    const date = new Date(`${iso}T12:00:00Z`);
    const breakWeek = semester.excludedDates.includes(iso);
    return { iso, date: `${date.getUTCMonth() + 1}/${date.getUTCDate()}`, week: breakWeek ? "휴강" : `${["일", "월", "화", "수", "목", "금", "토"][date.getUTCDay()]}요일`, breakWeek };
  });
}

export function nextTeachingDate(dates: TeacherAgendaDate[], today: string) {
  const teaching = dates.filter((date) => !date.breakWeek);
  return teaching.find((date) => date.iso >= today)?.iso ?? teaching[teaching.length - 1]?.iso ?? dates[0]?.iso ?? today;
}
