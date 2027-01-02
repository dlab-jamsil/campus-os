export const gradeOptions = ["초1", "초2", "초3", "초4", "초5", "초6", "중1", "중2", "중3", "고1", "고2", "고3", "대1", "대2", "대3", "대4"];
const month = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", month: "numeric" });

export function schoolGrade(grade: string, status: string, date = new Date()) {
  if (status !== "active" && status !== "paused") return grade;
  const index = gradeOptions.indexOf(grade);
  if (index < 0 || index === gradeOptions.length - 1 || Number(month.format(date)) > 2) return grade;
  return `예비 ${gradeOptions[index + 1]}`;
}
