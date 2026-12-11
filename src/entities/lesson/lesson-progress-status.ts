import type { PageProgressSummary } from "./progress-summary";
export function lessonUnitStatus(progress?: PageProgressSummary) {
  if (progress?.completedAt && progress.graded === false) return {tone:"success",label:"완료 · 성적 제외"};
  if (progress?.completedAt && progress.graded && progress.score != null) return {tone:"success",label:`완료 · ${progress.score}점`};
  if (progress?.completedAt) return { tone: "success", label: progress.completionType === "SUBMISSION" ? "정답" : "확인 완료" };
  if (progress?.answers?.some(answer => answer.status === "PENDING")) return { tone: "pending", label: "교사 확인 대기" };
  if (progress?.answers?.some(answer => ["REVISION", "INCORRECT"].includes(answer.status))) return { tone: "retry", label: "다시 풀기" };
  if (progress?.finalResult === "EXECUTION_ERROR") return { tone: "retry", label: "실행 오류" };
  if (progress?.finalResult === "INCORRECT") return { tone: "retry", label: "다시 풀기" };
  if (progress?.finalResult === "CORRECT") return { tone: "success", label: "정답 · 진행 중" };
  return { tone: "pending", label: progress?.visitedAt ? "학습 중" : "미완료" };
}
