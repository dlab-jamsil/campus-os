import { lessonLibraryVisibility, type LessonLibraryItem } from "../../entities/lesson/library-summary";
import { formatKoreaShortDate } from "../../shared/lib/korea-date";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import styles from "./LessonLibraryRows.module.css";

/** 수정 시각이 없거나 읽을 수 없으면 대시 대신 기록 없음으로 구분합니다. */
const UpdatedCell = ({ value }: { value: string | null }) => {
  const label = formatKoreaShortDate(value);
  return label ? <time dateTime={value!}>{label}</time> : <span className={styles.missing} title="서버가 수정 시각을 보내지 않았습니다">기록 없음</span>;
};

/** 게시된 정상 교안은 배지 없이 문구만 둡니다. 초안과 공개 설정 모순만 배지로 드러냅니다. */
const exceptionBadge = (item: LessonLibraryItem) => item.visibility.contradiction
  ? <StatusBadge status="게시 전" tone="warn" />
  : !item.published ? <StatusBadge status="초안" tone="neutral" /> : null;

export function LessonLibraryRows({ items, onOpen }: { items: LessonLibraryItem[]; onOpen: (collectionId: string) => void }) {
  return <table className={styles.table} data-testid="lesson-library-table">
    <caption className="sr-only">교안 목록</caption>
    <thead><tr><th scope="col">교안</th><th scope="col">연결 과정</th><th scope="col">학생 공개</th><th scope="col">구성</th><th scope="col">학습</th><th scope="col">수정</th></tr></thead>
    <tbody>{items.map(item => {
      const visibility = lessonLibraryVisibility(item);
      const badge = exceptionBadge(item);
      const { first, count } = item.courseLinks;
      return <tr data-collection-id={item.collectionId} key={item.collectionId}>
        <th className={styles.title} scope="row">
          <button onClick={() => onOpen(item.collectionId)} type="button">{item.title}</button>
          {badge && <span className={styles.mobileBadge}>{badge}</span>}
        </th>
        <td className={styles.course} data-empty={!first}>{first ? <>{first.courseName}{count > 1 && <span className={styles.muted}> 외 {count - 1}</span>}</> : "연결 없음"}</td>
        <td className={styles.visibility} data-tone={visibility.tone}>{badge}<span>{visibility.label}</span></td>
        <td className={styles.structure} data-empty={item.chapterCount === 0}>{item.chapterCount > 0 ? <>{item.chapterCount}챕터<span className={styles.wideOnly}> · {item.unitCount}쪽</span></> : "챕터 없음"}</td>
        <td className={styles.learning} data-empty={item.inProgressStudentCount == null && item.completedStudentCount == null && item.learningStudentCount === 0 && item.pendingReviewCount === 0}>
          {item.inProgressStudentCount != null && item.completedStudentCount != null ? <><span>진행<span className={styles.wideOnly}> 중</span> {item.inProgressStudentCount}<span className={styles.wideOnly}>명</span></span><span>완료 {item.completedStudentCount}<span className={styles.wideOnly}>명</span></span></> : item.learningStudentCount > 0 ? <span>{item.learningStudentCount}명 최근 학습</span> : item.pendingReviewCount === 0 && <span>—</span>}
          {item.pendingReviewCount > 0 && <span className={styles.review}>검토<span className={styles.wideOnly}> 대기</span> {item.pendingReviewCount}</span>}
        </td>
        <td className={styles.updated} data-empty={!formatKoreaShortDate(item.updatedAt) || undefined}><UpdatedCell value={item.updatedAt} /></td>
      </tr>;
    })}</tbody>
  </table>;
}
