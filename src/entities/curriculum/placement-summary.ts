import type { AssessmentAssignment } from "../testing/assessment-models";
import type { CurriculumPlacement } from "./models";

const samePosition = (a: { currentNodeId: string | null; currentStageIndex: number | null }, b: { currentNodeId: string | null; currentStageIndex: number | null }) =>
  a.currentNodeId === b.currentNodeId && a.currentStageIndex === b.currentStageIndex;

/**
 * 현재 과정·단계로 옮긴 배치 이력의 시각입니다.
 * 다음 과정·마친 과정만 바뀐 이력은 건너뛰고, 이력이 없거나 현재 위치와 맞지 않으면 null입니다.
 */
export function stageStartedAt(placement: CurriculumPlacement): string | null {
  if (!placement.currentNodeId) return null;
  const moves = [...placement.history].sort((a, b) => b.revision - a.revision).filter((change) => !samePosition(change.previous, change.current));
  const latest = moves[0];
  return latest && samePosition(latest.current, placement) ? latest.changedAt : null;
}

export type AssessmentSummary = { score?: number | null; maximumScore?: number | null; recommendedStageId?: string | null; recommendedNodeName?: string | null; title: string; label: string; tone: "action" | "warn" | "progress" | "done" | "neutral" };

/** 취소되지 않은 가장 최근 배정의 진단 이름과 응시 상태입니다. 확정 점수와 추천 과정·단계만 전달하며 등급은 만들지 않습니다. */
export function latestAssessment(assignments: AssessmentAssignment[]): AssessmentSummary | null {
  const latest = assignments.filter((item) => item.status !== "CANCELLED").sort((a, b) => b.assignedAt.localeCompare(a.assignedAt))[0];
  if (!latest) return null;
  const attempt = latest.attemptStatus;
  const scores = attempt === "GRADED" || attempt === "EXPIRED" ? { score: latest.score, maximumScore: latest.maximumScore, recommendedStageId: latest.recommendedStageId, recommendedNodeName: latest.recommendedNodeName } : {};
  if (attempt === "GRADED") return { ...scores, title: latest.assessmentTitle, label: "채점 완료", tone: "done" };
  if (attempt === "SUBMITTED" || attempt === "REVIEW_REQUIRED") return { ...scores, title: latest.assessmentTitle, label: "채점 대기", tone: "warn" };
  if (latest.status === "COMPLETED") return { ...scores, title: latest.assessmentTitle, label: "응시 완료", tone: "done" };
  if (latest.status === "IN_PROGRESS" || attempt === "IN_PROGRESS") return { ...scores, title: latest.assessmentTitle, label: "응시 중", tone: "progress" };
  if (latest.status === "EXPIRED" || attempt === "EXPIRED") return { ...scores, title: latest.assessmentTitle, label: "기한 지남", tone: "neutral" };
  return { ...scores, title: latest.assessmentTitle, label: "응시 전", tone: "neutral" };
}
