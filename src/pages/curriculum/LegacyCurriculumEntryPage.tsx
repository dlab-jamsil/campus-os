import { Navigate } from "react-router-dom";
import styles from "./LegacyCurriculumEntryPage.module.css";

export function LegacyCurriculumEntryPage() {
  const campusId = import.meta.env.VITE_PUBLIC_CURRICULUM_CAMPUS_ID?.trim() ?? "";
  if (/^[1-9]\d*$/.test(campusId) && Number.isSafeInteger(Number(campusId))) {
    return <Navigate replace to={`/public/campuses/${campusId}/curriculum`} />;
  }
  return <main className={styles.notice}><p role="status">커리큘럼 안내 주소가 바뀌었습니다. 학원에서 받은 새 링크로 접속해 주세요.</p></main>;
}
