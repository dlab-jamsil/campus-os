import { useState } from "react";
import type { CourseDefinition, RoadmapGroup } from "../../entities/models";
import type { StageInput } from "../../entities/course/api/course-roadmap-repository";
import { nextStageSequence } from "../../entities/course/lib/roadmap-order";
import { Modal } from "../../shared/ui/Modal";
import styles from "./CurriculumModals.module.css";
const cx = (...names: Array<string | false | undefined>) => names.filter(Boolean).join(" ");
export type RoadmapNode = RoadmapGroup["items"][number];

export function RoadmapNodeModal({ courses, group, item, onClose, onSave }: { courses: CourseDefinition[]; group: RoadmapGroup; item?: RoadmapNode; onClose: () => void; onSave: (item: StageInput) => void }) {
  const [draft, setDraft] = useState<StageInput>(item ? { id: item.id, courseId: item.courseId, detail: item.detail, sequence: item.sequence, version: item.version } : { courseId: courses[0]?.id ?? "", detail: "", sequence: nextStageSequence(group.items) });
  return <Modal ariaLabel={item ? "트랙 수업 수정" : "트랙에 수업 추가"} className={styles["curriculum-modal"]} eyebrow={`${group.label} 트랙`} onClose={onClose} title={item ? "트랙 수업 수정" : "트랙에 수업 추가"}>
    <div className={styles["curriculum-form-grid"]}>
      <label className={styles.full}><span>등록할 수업</span><select autoFocus aria-label="등록할 수업" onChange={(event) => setDraft({ ...draft, courseId: event.target.value })} value={draft.courseId}>{courses.map((course) => <option key={course.id} value={course.id}>{course.name}</option>)}</select></label>
      <label className={styles.full}><span>학습 내용</span><textarea onChange={(event) => setDraft({ ...draft, detail: event.target.value })} rows={4} value={draft.detail} /></label>
    </div>
    <div className="feedback-actions"><button className="ghost-button" onClick={onClose} type="button">취소</button><button className="primary-button" disabled={!draft.courseId} onClick={() => onSave(draft)} type="button">저장</button></div>
  </Modal>;
}
