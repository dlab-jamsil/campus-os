import { ArrowRight } from "lucide-react";
import { useEffect, useState } from "react";
import type { AssessmentAnswerInput, AssessmentAssignment, AssessmentAttempt, AssessmentDetail } from "../../entities/testing/assessment-models";
import { AssessmentStartModal } from "../../features/testing/AssessmentStartModal";
import { StudentAssessmentAttempt } from "../../features/testing/StudentAssessmentAttempt";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import styles from "./TestingPages.module.css";

export type StudentPlacementTestPageProps = {
  stageNames?: Record<string, string>;
  assignments: AssessmentAssignment[];
  detail: AssessmentDetail | null;
  attempt: AssessmentAttempt | null;
  error: Error | null;
  isLoading: boolean;
  isStarting: boolean;
  isSubmitting: boolean;
  onBack: () => void;
  onRetry: () => void;
  onStart: (assessmentId: string) => Promise<unknown>;
  onSaveAnswer: (answer: AssessmentAnswerInput) => Promise<unknown>;
  onSubmit: (answers: AssessmentAnswerInput[]) => Promise<unknown>;
};

export function StudentPlacementTestPage({ stageNames = {}, assignments, detail, attempt, error, isLoading, isStarting, isSubmitting, onBack, onRetry, onStart, onSaveAnswer, onSubmit }: StudentPlacementTestPageProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const startTarget = assignments.find((item) => item.id === selectedId && item.status === "ASSIGNED");
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const boundaries = assignments.flatMap((item) => [item.availableFrom, item.dueAt])
      .flatMap((value) => value ? [Date.parse(value)] : []).filter((time) => time > now);
    if (!boundaries.length) return;
    const next = Math.min(...boundaries);
    const timer = window.setTimeout(() => setNow(Date.now()), Math.min(2_147_483_647, Math.max(0, next - Date.now())));
    return () => window.clearTimeout(timer);
  }, [assignments, now]);
  if (detail && attempt) return <section className="single-page-detail"><StudentAssessmentAttempt key={attempt.id} onSaveAnswer={onSaveAnswer} attempt={attempt} detail={detail} error={error} isSubmitting={isSubmitting} onBack={onBack} onSubmit={onSubmit} /></section>;

  const selectAssignment = async (assignment: AssessmentAssignment) => {
    if (assignment.status === "IN_PROGRESS") { await onStart(assignment.assessmentId); return; }
    setSelectedId(assignment.id);
  };

  return (
    <section className={styles.hub}>
      <AsyncStateNotice error={error} isLoading={isLoading} isPending={isStarting} onRetry={onRetry} />
      <article className={`section-panel ${styles.intro}`}>
        <div>
          <h3>응시할 테스트</h3>
          <span>수업 배치나 복습 확인에 필요한 테스트를 선택하세요.</span>
        </div>
        <StatusBadge status={`${assignments.filter((item) => item.status === "ASSIGNED" || item.status === "IN_PROGRESS").length}개`} />
      </article>
      <div className={styles.grid}>
        {!isLoading && !error && assignments.length === 0 && <div className="empty-state">선생님이 배정한 진단 테스트가 없습니다.</div>}
        {assignments.filter((item) => item.status !== "CANCELLED").map((assignment) => {
          const upcoming = assignment.status === "ASSIGNED" && assignment.availableFrom && Date.parse(assignment.availableFrom) > now;
          const closed = assignment.status === "ASSIGNED" && assignment.dueAt && Date.parse(assignment.dueAt) <= now;
          const canStart = assignment.status === "IN_PROGRESS" || (assignment.status === "ASSIGNED" && !upcoming && !closed);
          return <button className={styles.card} data-startable={canStart} disabled={isStarting || !canStart} key={assignment.id} onClick={() => void selectAssignment(assignment).catch(() => undefined)} type="button">
              <span>{upcoming ? "시작 전" : closed ? "응시 마감" : assignment.status === "IN_PROGRESS" ? "응시 중" : assignment.status === "ASSIGNED" ? "응시 가능" : assignment.status === "EXPIRED" ? "시간 종료" : "응시 완료"}</span>
              <strong>{assignment.assessmentTitle}</strong>
              {assignment.score != null && assignment.maximumScore != null && <span>점수 {assignment.score}/{assignment.maximumScore}</span>}
              {assignment.recommendedNodeName ? <span>추천 과정: {assignment.recommendedNodeName}</span> : assignment.recommendedStageId && stageNames[assignment.recommendedStageId] && <span>추천 단계: {stageNames[assignment.recommendedStageId]}</span>}
              <em>{assignment.assessmentDescription ?? "설명이 없습니다."}</em><small>{canStart ? `${assignment.durationMinutes ?? "-"}분 · 시작 후 타이머가 진행됩니다.` : upcoming ? "예약된 시간에 응시할 수 있습니다." : closed ? "응시 기간이 끝났습니다." : "완료된 테스트입니다."}</small>
              {canStart && <span className={styles.startAction}>{assignment.status === "IN_PROGRESS" ? "이어서 풀기" : "시작하기"}<ArrowRight aria-hidden="true" size={16} /></span>}
            </button>;
        })}
      </div>
      {startTarget && (!startTarget.dueAt || Date.parse(startTarget.dueAt) > now) && <AssessmentStartModal assignment={startTarget} isStarting={isStarting} onClose={() => setSelectedId(null)} onStart={() => onStart(startTarget.assessmentId)} />}
    </section>
  );
}
