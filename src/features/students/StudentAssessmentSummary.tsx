import type { AssessmentAssignment } from "../../entities/testing/assessment-models";
import { latestAssessment } from "../../entities/curriculum/placement-summary";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { StatusBadge } from "../../shared/ui/StatusBadge";

export type StudentAssessmentQuery = { data: AssessmentAssignment[] | null; isLoading: boolean; error: Error | null; retry: () => void };

export function StudentAssessmentSummary({ query, stageNames }: { query: StudentAssessmentQuery; stageNames: Record<string, string> }) {
  const assessment = latestAssessment(query.data ?? []);
  const stageName = assessment?.recommendedStageId ? stageNames[assessment.recommendedStageId] : undefined;
  return <section className="section-panel" aria-label="최근 진단">
    <h3>최근 진단</h3>
    {query.isLoading ? <p>진단을 불러오고 있습니다.</p> : query.error ? <AsyncStateNotice error={query.error} isLoading={false} isPending={false} onRetry={query.retry} /> : assessment ? <>
      <p>{assessment.title} <StatusBadge tone={assessment.tone} status={assessment.label} /></p>
      {assessment.score != null && assessment.maximumScore != null && <p>진단 점수 {assessment.score}/{assessment.maximumScore}</p>}
      {assessment.recommendedNodeName ? <p>추천 과정: {assessment.recommendedNodeName}</p> : stageName && <p>추천 단계: {stageName}</p>}
    </> : <p>배정된 진단이 없습니다.</p>}
  </section>;
}
