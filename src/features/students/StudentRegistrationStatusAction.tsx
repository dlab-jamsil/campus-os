import { useState } from "react";
import type { StudentDetail } from "../../entities/student/api/student-directory-mapper";
import type { StudentProfileInput } from "../../entities/student/api/student-directory-repository";
import { Modal } from "../../shared/ui/Modal";
import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import styles from "./StudentRegistrationStatusAction.module.css";

export function StudentRegistrationStatusAction({ student, pending, onSave }: { student: StudentDetail; pending: boolean; onSave: (input: StudentProfileInput) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const feedback = useActionFeedback();
  const label = student.status === "temporary" ? "정식 등록" : "재원 전환";
  const submit = async () => {
    const saved = await feedback.run(() => onSave({ id: student.id, name: student.name, birthDate: student.birthDate, schoolName: student.schoolName, grade: student.grade, phone: student.phone, email: student.email, address: student.address, memo: student.memo, status: "ACTIVE", confirmRegistration: student.status === "temporary" }));
    if (saved) setOpen(false);
  };
  return <><button className={`ghost-button ${styles.actionButton}`} onClick={() => setOpen(true)} type="button">{label}</button>
    {open && <Modal title={`${student.name} 학생 ${label}`} dismissible={!pending} onClose={() => setOpen(false)}>
      <p>{student.status === "temporary" ? "임시 학생을 정식 재원생으로 등록합니다. 기존 학생과 수강 기록은 유지됩니다." : "대기 중인 학생을 재원으로 전환합니다. 수강 반 배정은 시간표에서 확인해 주세요."}</p>
      {feedback.notice}<div className={styles.actions}><button className="ghost-button" disabled={pending} onClick={() => setOpen(false)} type="button">취소</button><button className="primary-button" disabled={pending} onClick={() => void submit()} type="button">{pending ? "처리 중" : label}</button></div>
    </Modal>}
  </>;
}
