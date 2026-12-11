import type { LearningRisk, LearningStudentRow } from "../../entities/lesson/learning-summary";

const DAY = 24 * 60 * 60 * 1000;
export const percent = (rate: number) => Math.round(rate * 100);
export const daysSince = (iso: string | null, now = Date.now()) => iso ? Math.max(0, Math.floor((now - new Date(iso).getTime()) / DAY)) : null;
export const agoLabel = (iso: string | null, now = Date.now()) => {
  const days = daysSince(iso, now);
  if (days === null) return "학습 기록 없음";
  return days === 0 ? "오늘" : `${days}일 전`;
};
export const answerTypeLabel = (type: string) => ({ essay: "서술형", short: "단답형", choice: "객관식", code: "코드" } as Record<string, string>)[type.toLowerCase()] ?? "답안";
export const riskTone = (risk: LearningRisk) => risk === "NOT_STARTED" ? "action" : "warn";
export function riskLabel(student: Pick<LearningStudentRow, "risk" | "lastLearnedAt">, now = Date.now()) {
  if (student.risk === "NOT_STARTED") return "미시작";
  if (student.risk === "STALLED") { const days = daysSince(student.lastLearnedAt, now); return days === null ? "멈춤" : `${days}일째 멈춤`; }
  if (student.risk === "LOW_PROGRESS") return "진도 하위 10%";
  return "";
}
/** 농도 단계 0~4. 색만으로 전달하지 않도록 cellLabel과 함께 씁니다. */
export const heatLevel = (rate: number) => rate <= 0 ? 0 : rate >= 1 ? 4 : rate < 0.34 ? 1 : rate < 0.67 ? 2 : 3;
export const cellLabel = (rate: number, pendingReview: boolean) => `${rate <= 0 ? "시작 전" : rate >= 1 ? "완료" : `${percent(rate)}% 완료`}${pendingReview ? " · 검토 대기" : ""}`;
export const chapterNumber = (sequence: number) => String(sequence).padStart(2, "0");
