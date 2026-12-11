import type { Lesson } from "../../entities/models";
import styles from "./LessonLibraryExternal.module.css";

const hostOf = (href?: string) => {
  if (!href) return "";
  try { return new URL(href).hostname.replace(/^www\./, ""); } catch { return ""; }
};

/** 교안에 속하지 않은 외부 자료. 같은 제목을 주소로 구분합니다. */
export function LessonLibraryExternal({ lessons, onOpen }: { lessons: Lesson[]; onOpen: (id: string) => void }) {
  if (!lessons.length) return <div className={styles.empty} role="status"><strong>등록된 외부 자료가 없습니다.</strong><span>외부 교안 등록으로 수업에 쓸 링크를 추가할 수 있습니다.</span></div>;
  return <ul aria-label="외부 자료" className={styles.list}>
    {lessons.map(lesson => <li key={lesson.id}>
      <button onClick={() => onOpen(lesson.id)} type="button">{lesson.title}</button>
      <span className={styles.meta}>{[hostOf(lesson.href), lesson.visibility].filter(Boolean).join(" · ")}</span>
    </li>)}
  </ul>;
}
