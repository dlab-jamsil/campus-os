import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import { Clock3, FileQuestion, ShieldCheck } from "lucide-react";
import type { AssessmentAssignment } from "../../entities/testing/assessment-models";
import { Modal } from "../../shared/ui/Modal";
import styles from "./AssessmentStartModal.module.css";

type Props = {
  assignment: AssessmentAssignment;
  isStarting: boolean;
  onClose: () => void;
  onStart: () => Promise<unknown>;
};

export function AssessmentStartModal({ assignment, isStarting, onClose, onStart }: Props) {
  const feedback = useActionFeedback();
  const start = async () => {
    await onStart();
    onClose();
  };
  return <Modal dismissible={!isStarting} eyebrow="응시 전 확인" onClose={onClose} title={assignment.assessmentTitle}>
    <div className={styles.content}>
      <p>{assignment.assessmentDescription ?? "배정된 진단 테스트입니다."}</p>
      <div className={styles.facts}>
        <div><Clock3 size={18} /><span>제한 시간<strong>{assignment.durationMinutes ?? "-"}분</strong></span></div>
        {assignment.questionCount !== null && <div><FileQuestion size={18} /><span>문항 수<strong>{assignment.questionCount}</strong></span></div>}
      </div>
      <div className={styles.notice}><ShieldCheck size={19} /><div><strong>시작하면 제한 시간이 바로 진행됩니다.</strong><span>답안은 작성하는 동안 자동으로 저장되며, 제출 전까지 수정할 수 있습니다.</span></div></div>
      {feedback.notice}<div className={styles.actions}><button className="ghost-button" disabled={isStarting} onClick={onClose} type="button">취소</button><button autoFocus className="primary-button" disabled={isStarting} onClick={() => void feedback.run(() => start())} type="button">{isStarting ? "시험 준비 중…" : "응시 시작"}</button></div>
    </div>
  </Modal>;
}
