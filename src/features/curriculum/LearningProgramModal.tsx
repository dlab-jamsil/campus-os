import { useState } from "react";
import type { LearningProgram } from "../../entities/models";
import type { ProgramInput } from "../../entities/course/api/course-roadmap-repository";
import { Modal } from "../../shared/ui/Modal";
import styles from "./CurriculumModals.module.css";

export function LearningProgramModal({ program, nextOrder, onClose, onSave }: { program?: LearningProgram; nextOrder: number; onClose: () => void; onSave: (program: ProgramInput) => void }) {
  const [draft, setDraft] = useState<ProgramInput>(program ? { id: program.id, version: program.version, name: program.name, description: program.description, order: program.order } : { name: "", description: "", order: nextOrder });
  return <Modal ariaLabel={program ? "과정 수정" : "새 과정 추가"} className={styles["curriculum-modal"]} eyebrow="학습 로드맵" onClose={onClose} title={program ? "과정 수정" : "새 과정 추가"}>
    <div className={styles["curriculum-form-grid"]}>
      <label className={styles.full}><span>과정명</span><input autoFocus onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="예: 정규 수업 과정" value={draft.name} /></label>
      <label className={styles.full}><span>설명</span><textarea onChange={(event) => setDraft({ ...draft, description: event.target.value })} placeholder="학생에게 이 과정의 목표를 짧게 설명해 주세요." rows={3} value={draft.description} /></label>
    </div>
    <div className="feedback-actions"><button className="ghost-button" onClick={onClose} type="button">취소</button><button className="primary-button" disabled={!draft.name.trim()} onClick={() => onSave(draft)} type="button">저장</button></div>
  </Modal>;
}
