import { RefreshCw } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { useEffect, useState } from "react";
import type { CertificationLearningData, ReplaceCertificationCourses } from "../../entities/student/api/certification-learning-data";
import { Modal } from "../../shared/ui/Modal";
import styles from "./CertificationCoursesEditor.module.css";

export type CertificationCoursesProps = {
  courses: { id: string; name: string }[]; coursesError: Error | null; coursesLoading: boolean; onRetryCourses: () => void;
  onReplaceCourses: (input: ReplaceCertificationCourses) => Promise<void>; replacingCourses: boolean;
};

export function CertificationCoursesEditor({ name, initial, courses, coursesError, coursesLoading, onRetryCourses, onReplaceCourses, replacingCourses, onClose }: CertificationCoursesProps & { name: string; initial: CertificationLearningData; onClose: () => void }) {
  const [selected, setSelected] = useState(initial.courses.map((course) => course.courseId));
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { setSelected(initial.courses.map((course) => course.courseId)); }, [initial]);
  const options = [...courses, ...initial.courses.filter((course) => !courses.some((option) => option.id === course.courseId)).map((course) => ({ id: course.courseId, name: course.name }))];
  const save = async () => {
    setError(null);
    try { await onReplaceCourses({ certificationId: initial.certificationId, courseIds: selected, version: initial.version }); onClose(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "연결 과정을 저장하지 못했습니다."); }
  };
  return <Modal title={`${name} 연결 과정`} ariaLabel="연결 과정 수정" dismissible={!replacingCourses} onClose={onClose}>
    <div className={styles.form}><p>여러 과정을 선택할 수 있습니다. 모두 해제하고 저장하면 과정 연결이 없어집니다.</p>
      {coursesLoading && <p role="status">과정 목록을 불러오는 중입니다.</p>}
      {coursesError && <div role="alert">과정 목록을 불러오지 못했습니다. <button className="ghost-button" onClick={onRetryCourses} type="button">과정 다시 불러오기</button></div>}
      <fieldset disabled={replacingCourses || coursesLoading || !!coursesError}><legend>연결할 과정 ({selected.length}/100)</legend>{options.map((course) => <label key={course.id}><input type="checkbox" checked={selected.includes(course.id)} onChange={(event) => setSelected((current) => event.target.checked ? [...current, course.id] : current.filter((id) => id !== course.id))} />{course.name}</label>)}{!options.length && !coursesLoading && <p>등록된 과정이 없습니다.</p>}</fieldset>
      {error && <div role="alert"><p>{error}</p><button className="ghost-button" disabled={coursesLoading || replacingCourses} onClick={onRetryCourses} type="button">과정 목록 새로고침</button></div>}
      <footer><button className="ghost-button" disabled={replacingCourses} onClick={onClose} type="button">취소</button><button className="primary-button" disabled={replacingCourses || coursesLoading || !!coursesError || selected.length > 100} onClick={() => void save()} type="button">{replacingCourses ? "저장 중…" : "연결 과정 저장"}</button></footer>
    </div>
  </Modal>;
}
