import { CurriculumStageSelect } from "./CurriculumStageSelect";
import { useRef, useState } from "react";
import type { ScheduleClass } from "../../entities/schedule/api/schedule-repository";
import { Modal } from "../../shared/ui/Modal";
import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import styles from "./ScheduleManagementModals.module.css";

export function ClassNameDialog({ current, pending, onSave, onClose }: {
  current: ScheduleClass;
  pending: boolean;
  onSave: (value: ScheduleClass) => Promise<unknown>;
  onClose: () => void;
}) {
  const [name, setName] = useState(current.name);
  const [stage, setStage] = useState(current.curriculumNodeId);
  const input = useRef<HTMLInputElement>(null);
  const feedback = useActionFeedback();
  const valid = name.trim().length > 0 && (name.trim() !== current.name || (stage ?? "") !== (current.curriculumNodeId ?? "")) && !pending;
  return <Modal ariaLabel="수업 이름·단계 변경" title="수업 이름·단계 변경" initialFocusRef={input}
    dismissible={!pending} onClose={onClose} className={styles.modal}>
    <form onSubmit={(event) => {
      event.preventDefault();
      if (valid) void feedback.run(() => onSave({ ...current, curriculumNodeId: stage, name: name.trim() }).then(onClose));
    }}>
      <div className={styles.grid}>
        <label className={styles.wide}><span>수업 이름</span>
          <input ref={input} required maxLength={120} disabled={pending} value={name}
            onChange={(event) => setName(event.target.value)} />
          <small>이 반의 모든 회차에 적용됩니다.</small>
        </label>
        <CurriculumStageSelect courseId={current.courseId} value={stage} disabled={pending} onChange={setStage} />
      </div>
      {feedback.notice}
      <div className={styles.actions}>
        <button type="button" className="ghost-button" disabled={pending} onClick={onClose}>취소</button>
        <button type="submit" className="primary-button" disabled={!valid}>{pending ? "저장 중" : "저장"}</button>
      </div>
    </form>
  </Modal>;
}
