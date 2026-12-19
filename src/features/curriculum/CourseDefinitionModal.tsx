import { Link } from "react-router-dom";
import { useState } from "react";
import type { CourseDefinition } from "../../entities/models";
import type { CourseInput } from "../../entities/course/api/course-roadmap-repository";
import { Modal } from "../../shared/ui/Modal";
import styles from "./CurriculumModals.module.css";

export function CourseDefinitionModal({ initialName, course, onClose, onSave }: { initialName?: string; course?: CourseDefinition; onClose: () => void; onSave: (course: CourseInput) => Promise<void> }) {
  const [draft, setDraft] = useState<CourseInput>(course ? { id: course.id, version: course.version, name: course.name, category: course.category, target: course.target, description: course.description, durationMinutes: course.durationMinutes, status: course.status } : { name: initialName ?? "", category: initialName ? "" : "Python", target: "전체", description: "", durationMinutes: 120, status: initialName ? "운영 중" : "준비 중" });
  const [submitting, setSubmitting] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const save = async () => {
    if (submitting) return;
    setSubmitting(true); setSaveError(null);
    try { await onSave(draft); }
    catch (cause) { setSaveError(cause instanceof Error ? cause.message : "과정을 저장하지 못했습니다. 입력 내용을 유지한 채 다시 시도해 주세요."); }
    finally { setSubmitting(false); }
  };
  return <Modal ariaLabel={course ? "과정 수정" : initialName ? "수업 설정" : "새 과정 추가"} className={styles["curriculum-modal"]} dismissible={!submitting} onClose={onClose} title={course ? "과정 수정" : initialName ? "수업 설정" : "새 과정 추가"}>
    <div className={styles["curriculum-form-grid"]}>
      <label><span>과정명</span><input autoComplete="off" autoFocus maxLength={120} readOnly={!!initialName && initialName.length <= 120} name="course-name" onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="예: Python C2" value={draft.name} /></label>
      <label><span>분류</span><select name="course-category" onChange={(event) => setDraft({ ...draft, category: event.target.value })} value={draft.category}>{initialName && <option value="" disabled>분류 선택</option>}<option>블록코딩</option><option>Python</option><option>프로젝트/기타</option></select></label>
      <label><span>권장 대상</span><input autoComplete="off" name="course-target" onChange={(event) => setDraft({ ...draft, target: event.target.value })} placeholder="예: 초등 고학년 이상" value={draft.target} /></label>
      <label><span>수업 시간(분)</span><input min={1} name="course-duration" onChange={(event) => setDraft({ ...draft, durationMinutes: Number(event.target.value) })} type="number" value={draft.durationMinutes} /></label>
      <label><span>상태</span><select name="course-status" onChange={(event) => setDraft({ ...draft, status: event.target.value as CourseDefinition["status"] })} value={draft.status}><option>운영 중</option><option>준비 중</option><option>보관됨</option></select></label>
      <p className={`${styles.full} ${styles.courseLinkHelp}`}>{course ? <Link to={`/lessons?view=links&course=${course.id}`}>교안 연결 관리에서 순서와 학생 공개 설정하기</Link> : initialName ? "저장하면 시간표에 사용할 과정이 만들어집니다. 보드 연결은 초안을 저장하고 게시하면 반영됩니다." : "과정을 저장한 뒤 교안 연결 관리에서 교안을 연결할 수 있습니다."}</p>
      <label className={styles.full}><span>설명</span><textarea name="course-description" onChange={(event) => setDraft({ ...draft, description: event.target.value })} rows={3} value={draft.description} /></label>
    </div>
    {draft.name.trim().length > 120 && <p role="alert">시간표에 사용할 이름을 120자 이하로 줄여 주세요.</p>}
    {saveError && <div className={styles.saveError} role="alert">{saveError}</div>}
    <div className="feedback-actions"><button className="ghost-button" disabled={submitting} onClick={onClose} type="button">취소</button><button className="primary-button" disabled={submitting || !draft.category || draft.name.trim().length > 120 || !draft.name.trim() || draft.durationMinutes < 1} onClick={() => void save()} type="button">{submitting ? "저장 중…" : "저장"}</button></div>
  </Modal>;
}
