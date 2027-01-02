import type { LearningBlock } from "../../entities/lesson/student-learning";

export const verdict = { CORRECT: "정답", APPROVED: "검토 완료", INCORRECT: "오답", ERROR: "실행 오류", REVISION: "수정 요청", PENDING: "검토 대기" };
export const needsHelp = ({ status }: LearningBlock) => ["INCORRECT", "ERROR", "REVISION"].includes(status);
export const problem = (kind: string) => ({ code: "코드", choice: "객관식", short: "단답형", essay: "서술형" }[kind] ?? "문제");
const formatter = new Intl.DateTimeFormat("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Seoul" });
export const when = (instant: string) => formatter.format(new Date(instant));
export function duration(seconds: number | null) {
  if (seconds === null) return "미측정";
  if (seconds < 60) return `${seconds}초`;
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? `${minutes}분` : `${Math.floor(minutes / 60)}시간 ${minutes % 60}분`;
}
