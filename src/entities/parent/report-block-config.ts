import type { ParentReport } from "./models";
import type { ParentReportAttainment, ParentReportBlockType, ParentReportGoalScore, ParentReportMetric } from "./report-block-models";

/** Parent-facing block type names. TEXT has no badge because its label is the whole meaning. */
export const parentReportBlockTypeLabels: Record<ParentReportBlockType, string | null> = {
  TEXT: null, CLASS_INTRO: "수업 소개", GOAL_LIST: "학기 목표", GOAL_SCORES: "목표 도달", METRICS: "학습 지표",
  STRENGTHS: "잘한 점", IMPROVEMENTS: "보완할 점", ACHIEVEMENTS: "성과", ATTENDANCE: "출결",
};

export const parentReportMetricLabels: Record<ParentReportMetric, string> = {
  ATTENDANCE: "출석률", LESSON_PROGRESS: "교안 진도", LESSON_ACCURACY: "문제 정답률", ASSESSMENT_SCORE: "평가 점수", WORK_COUNT: "작품 수",
};

export const percent = (rate: number) => `${Math.round(rate * 100)}%`;
export const parentReportMetricValue = (metric: ParentReportMetric, value: number) => metric === "WORK_COUNT" ? `${value}개` : `${value}%`;

/** Sentence that carries the attainment meaning so colour and bar length are never the only signal. */
export function attainmentSentence(a: ParentReportAttainment, { withRate = true }: { withRate?: boolean } = {}): string {
  if (a.totalGoals === 0) return "평가한 목표가 아직 없어요.";
  const pending = a.scoredGoals < a.totalGoals ? ` 나머지 ${a.totalGoals - a.scoredGoals}개는 평가 전이에요.` : "";
  if (a.scale === "RUBRIC" && a.passedGoals !== null) {
    if (a.scoredGoals < a.totalGoals) return `목표 ${a.totalGoals}개 중 ${a.scoredGoals}개를 평가했고 ${a.passedGoals}개에 도달했어요.${pending}`;
    return `목표 ${a.totalGoals}개 중 ${a.passedGoals}개에 도달했어요.`;
  }
  if (a.scoredGoals < a.totalGoals) return `목표 ${a.totalGoals}개 중 ${a.scoredGoals}개를 평가했어요.${pending}`;
  // PERCENT has no pass count; the server's weighted average is the meaning parents need.
  return a.rate === null || !withRate ? `목표 ${a.totalGoals}개를 모두 평가했어요.` : `목표 ${a.totalGoals}개를 모두 평가했고 평균 도달률은 ${percent(a.rate)}예요.`;
}

/** Compact attainment for the report picker. */
export function attainmentShort(a: ParentReportAttainment): string | null {
  if (a.totalGoals === 0) return null;
  if (a.scoredGoals < a.totalGoals) return `목표 ${a.totalGoals}개 중 ${a.scoredGoals}개 평가`;
  if (a.scale === "RUBRIC" && a.passedGoals !== null) return `목표 ${a.totalGoals}개 중 ${a.passedGoals}개 도달`;
  return a.rate === null ? null : `평균 도달률 ${percent(a.rate)}`;
}

export type GoalScoreStatus = { tone: "passed" | "progress" | "pending" | "neutral"; label: string; detail: string | null };
/** Text status for one goal. RUBRIC shows the level and pass state; PERCENT shows the score. */
export function goalScoreStatus(goal: ParentReportGoalScore, scale: ParentReportAttainment["scale"]): GoalScoreStatus {
  if (goal.value === null) return { tone: "pending", label: "평가 전", detail: null };
  if (scale === "PERCENT") return { tone: "neutral", label: `${goal.value}%`, detail: null };
  const level = `${goal.levels}단계 중 ${goal.value}단계`;
  const detail = goal.levelLabel ? `${goal.levelLabel} · ${level}` : level;
  if (goal.passed === null) return { tone: "neutral", label: goal.levelLabel ?? level, detail: goal.levelLabel ? level : null };
  return goal.passed ? { tone: "passed", label: "도달", detail } : { tone: "progress", label: "연습 중", detail };
}

/** Short preview for the parent home. Block reports use their first written block, then the shared body. */
export function parentReportExcerpt(report: ParentReport): string {
  const text = report.blockContent?.blocks.find(block => block.type === "TEXT" || block.type === "CLASS_INTRO");
  if (text && (text.type === "TEXT" || text.type === "CLASS_INTRO")) return text.value.text;
  return report.sections?.learning ?? report.body;
}
