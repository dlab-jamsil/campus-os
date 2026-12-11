import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import { useMemo, useState } from "react";
import { Modal } from "../../shared/ui/Modal";
import styles from "./AssessmentAssignmentModal.module.css";

type StudentOption = { id: string; label: string; meta: string };

type Props = {
  assessmentId: string;
  assessmentTitle: string;
  isPending: boolean;
  onAssign: (input: { assessmentId: string; studentId: string; availableFrom: string | null; dueAt: string | null }) => Promise<unknown>;
  onClose: () => void;
  students: StudentOption[];
};

const instant = (value: string) => value ? new Date(value).toISOString() : null;

export function AssessmentAssignmentModal({ assessmentId, assessmentTitle, isPending, onAssign, onClose, students }: Props) {
  const feedback = useActionFeedback();
  const [query, setQuery] = useState("");
  const [studentId, setStudentId] = useState("");
  const [availableFrom, setAvailableFrom] = useState("");
  const [dueAt, setDueAt] = useState("");
  const filtered = useMemo(() => students.filter((student) => `${student.label} ${student.meta}`.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 30), [query, students]);
  const submit = async () => {
    await onAssign({ assessmentId, studentId, availableFrom: instant(availableFrom), dueAt: instant(dueAt) });
    onClose();
  };
  return <Modal className={styles.modal} dismissible={!isPending} eyebrow="진단 테스트 배정" onClose={onClose} title={assessmentTitle}>
    <div onChange={feedback.clear} className={styles.form}>
      <label><span>학생 검색</span><input autoFocus onChange={(event) => setQuery(event.target.value)} placeholder="이름 또는 학년으로 검색" value={query} /></label>
      <label><span>응시 학생</span><select aria-label="응시 학생" onChange={(event) => setStudentId(event.target.value)} value={studentId}><option value="">학생 선택</option>{filtered.map((student) => <option key={student.id} value={student.id}>{student.label} · {student.meta}</option>)}</select></label>
      <div className={styles.period}>
        <label><span>응시 가능 시작 (선택)</span><input onChange={(event) => setAvailableFrom(event.target.value)} type="datetime-local" value={availableFrom} /></label>
        <label><span>응시 마감 (선택)</span><input min={availableFrom || undefined} onChange={(event) => setDueAt(event.target.value)} type="datetime-local" value={dueAt} /></label>
      </div>
      <p>학생은 배정된 테스트만 볼 수 있으며, 시작하는 순간 제한 시간이 진행됩니다.</p>
      {feedback.notice}<div className={styles.actions}><button className="ghost-button" disabled={isPending} onClick={onClose} type="button">취소</button><button className="primary-button" disabled={!studentId || isPending || Boolean(availableFrom && dueAt && availableFrom >= dueAt)} onClick={() => void feedback.run(() => submit())} type="button">학생에게 배정</button></div>
    </div>
  </Modal>;
}
