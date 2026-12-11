import { useCallback, useEffect, useRef, useState } from "react";
import type { AcademicSemester } from "../../entities/schedule/api/schedule-repository";
import type { DeleteSemesterInput, SemesterDeletionPreview } from "../../entities/schedule/api/semester-deletion-repository";
import { Modal } from "../../shared/ui/Modal";
import styles from "./SemesterDeleteModal.module.css";

type Props = {
  semester: AcademicSemester;
  isPending: boolean;
  onClose: () => void;
  onLoad: (id: string) => Promise<SemesterDeletionPreview>;
  onDelete: (input: DeleteSemesterInput) => Promise<unknown>;
};
export function SemesterDeleteModal({ semester, isPending, onClose, onLoad, onDelete }: Props) {
  const [preview, setPreview] = useState<SemesterDeletionPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [revision, setRevision] = useState(0);
  const submitting = useRef(false);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const reload = useCallback(() => { setPreview(null); setLoading(true); setConfirmation(""); setRevision((value) => value + 1); }, []);
  useEffect(() => {
    let active = true;
    void onLoad(semester.id).then((result) => { if (active) { setPreview(result); setError(""); } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "삭제할 학기 정보를 불러오지 못했습니다."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [onLoad, semester.id, revision]);
  const remove = async () => {
    if (!preview || preview.defaultSemester || submitting.current || confirmation.trim() !== preview.name) return;
    submitting.current = true; setError("");
    try { await onDelete({ id: preview.semesterId, version: preview.version, confirmationName: confirmation }); onClose(); }
    catch (cause) {
      setError(cause instanceof Error ? cause.message : "학기를 삭제하지 못했습니다.");
      setPreview(null); // A retry must review fresh version, default status and counts.
    } finally { submitting.current = false; }
  };
  return <Modal title="학기 삭제 확인" onClose={onClose} dismissible={!isPending} initialFocusRef={cancelRef}>
    <div className={styles.content}>
      <strong>{preview?.name ?? semester.name}</strong>
      {loading ? <p role="status">삭제할 학기 정보를 확인하고 있습니다.</p> : preview && <>
        <p>이 학기와 수업이 시간표에서 사라지고 진행 중인 학생 배정은 종료됩니다. 이 화면에서는 되돌릴 수 없습니다.</p>
        <dl className={styles.counts}>
          <div><dt>수업</dt><dd>{preview.classCount}개 · {preview.sessionCount}회차</dd></div>
          <div><dt>학생 배정</dt><dd>{preview.studentCount}명 · {preview.enrollmentCount}건</dd></div>
          <div><dt>보존할 기록</dt><dd>출결 {preview.attendanceCount}건 · 피드백 {preview.feedbackCount}건</dd></div>
        </dl>
        <p>학생·보호자 정보, 교안, 기존 출결·피드백은 삭제되지 않습니다.</p>
        {preview.defaultSemester ? <p role="alert">현재 운영 중인 학기입니다. 다른 학기를 기본으로 설정한 뒤 삭제해 주세요.</p>
          : <label>확인을 위해 학기 이름을 입력해 주세요<input autoComplete="off" disabled={isPending} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></label>}
      </>}
      {error && <div role="alert"><p>{error}</p><button className="ghost-button" disabled={loading || isPending} type="button" onClick={reload}>최신 정보 다시 확인</button></div>}
      <div className={styles.actions}><button ref={cancelRef} className="ghost-button" disabled={isPending} type="button" onClick={onClose}>취소</button><button className="danger-button" disabled={loading || isPending || !preview || preview.defaultSemester || confirmation.trim() !== preview.name} type="button" onClick={() => { void remove(); }}>{isPending ? "삭제 중" : "학기 삭제"}</button></div>
    </div>
  </Modal>;
}
