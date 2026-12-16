import { UserRoundPlus } from "lucide-react";
import { Pencil } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import type { ManagedAssessment } from "../../entities/testing/assessment-models";
import { questionTypeLabels } from "../../features/testing/AssessmentQuestionEditor";
import styles from "./AssessmentWorkspace.module.css";

type Stage = { id: string; label: string };
export function assessmentCriteria(assessment: ManagedAssessment, stages: Stage[]) {
  const version = assessment.draft ?? assessment.published;
  const label = (id: string) => stages.find(stage => stage.id === id)?.label ?? "단계명 미확인";
  return { target: version?.targetStageId ? label(version.targetStageId) : "대상 단계 미지정", bands: version?.bands.map(band => `${band.minimumPercentage}% 이상 → ${label(band.recommendedStageId)}`) ?? [] };
}

export function AssessmentReadPanel({ assessment, stages, onEdit, onAssign, onClose, isPending }: {
  assessment: ManagedAssessment; stages: Stage[]; onEdit: () => void; onAssign: () => void; onClose: () => void; isPending: boolean;
}) {
  const version = assessment.draft ?? assessment.published;
  const criteria = assessmentCriteria(assessment, stages);
  return <section className={styles.readPanel} aria-label="진단 테스트 읽기">
    <header><h2>{version?.title ?? assessment.title}</h2><div><button className="ghost-button" onClick={onClose} type="button">닫기</button><IconButton label="편집" tone="primary" disabled={!version || isPending} onClick={onEdit} type="button"><Pencil aria-hidden="true" size={17} /></IconButton></div></header>
    <p>{assessment.draft ? `초안 v${assessment.draft.number}` : assessment.published ? `게시 v${assessment.published.number}` : "버전 없음"} · {version?.questions.length ?? 0}문항 · {version?.durationMinutes == null ? "시간 미설정" : `${version.durationMinutes}분`}</p>
    {version?.description && <p>{version.description}</p>}
    <dl><div><dt>대상 단계</dt><dd>{criteria.target}</dd></div><div><dt>점수대별 추천</dt><dd>{criteria.bands.length ? criteria.bands.map((band, index) => <span key={index}>{band}</span>) : "추천 기준 미설정"}</dd></div></dl>
    <ol className={styles.questions}>{version?.questions.map(question => <li key={question.id ?? question.order}><small>{question.order}번 · {questionTypeLabels[question.type]} · {question.points}점</small><p>{question.prompt}</p></li>)}</ol>
    {assessment.published && <IconButton label="학생 배정" disabled={isPending} onClick={onAssign} type="button"><UserRoundPlus aria-hidden="true" size={17} /></IconButton>}
  </section>;
}
