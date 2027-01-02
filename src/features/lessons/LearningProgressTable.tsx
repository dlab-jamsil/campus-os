import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, ArrowUpRight } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import type { LearningChapterSummary, LearningSort, LearningStudentRow, LessonListPage } from "../../entities/lesson/learning-summary";
import { cellLabel, chapterNumber, heatLevel, percent, riskLabel, riskTone } from "./learning-display";
import styles from "./LearningProgressTable.module.css";

const sortOptions: { value: LearningSort; label: string }[] = [
  { value: "RISK", label: "위험순" }, { value: "NAME", label: "이름순" },
  { value: "PROGRESS_ASC", label: "진도 낮은 순" }, { value: "PROGRESS_DESC", label: "진도 높은 순" },
];

export function LearningProgressTable({ origin, students, chapters, sort, onSort, onPage, selectedId, onSelect, loading }: {
  origin: { collectionId: string; classId: string; query: string };
  students: LessonListPage<LearningStudentRow>; chapters: LearningChapterSummary[]; sort: LearningSort; onSort: (sort: LearningSort) => void;
  onPage: (page: number) => void; selectedId: string; onSelect: (student: LearningStudentRow, trigger: HTMLElement) => void; loading: boolean;
}) {
  const first = students.page * students.size + 1;
  const last = students.page * students.size + students.content.length;
  return <section className={styles.table} aria-labelledby="learning-progress-title">
    <header>
      <h3 id="learning-progress-title">진도표</h3>
      <label className={styles.sort}><span className="sr-only">정렬</span><select aria-label="진도표 정렬" value={sort} onChange={event => onSort(event.target.value as LearningSort)}>{sortOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
      <p className={styles.legend}><span className={styles.legendScale} aria-hidden="true">{[0, 1, 2, 3, 4].map(level => <i key={level} data-level={level} />)}</span>진할수록 완료가 많음 · <span className={styles.legendPending} aria-hidden="true" />검토 대기</p>
    </header>
    {students.content.length === 0 ? <p className={styles.empty}>조건에 맞는 학생이 없습니다. 반이나 검색어를 바꿔 보세요.</p> : <>
      <div className={styles.scroller} role="region" aria-label="학생별 챕터 진도표" tabIndex={0} aria-busy={loading}>
        <table>
          <caption className="sr-only">학생별 전체 진도와 챕터별 완료 정도. 칸마다 완료 비율과 검토 대기 여부를 읽을 수 있습니다.</caption>
          <thead><tr>
            <th scope="col" className={styles.studentHead}>학생</th>
            <th scope="col" className={styles.progressHead}>진도</th>
            {chapters.map((chapter, index) => <th scope="col" key={chapter.chapterId} className={styles.chapterHead} title={chapter.title}><span aria-hidden="true">{chapterNumber(index + 1)}</span><span className="sr-only">{chapter.title}</span></th>)}
          </tr></thead>
          <tbody>{students.content.map(student => {
            const byChapter = new Map(student.chapterProgress.map(item => [item.chapterId, item]));
            return <tr key={student.studentId} data-selected={student.studentId === selectedId || undefined}>
              <th scope="row" className={styles.studentCell}>
                <div className={styles.rowLinks}><button type="button" className={styles.name} aria-expanded={student.studentId === selectedId} onClick={event => onSelect(student, event.currentTarget)}>{student.name}</button>
                  <Link aria-label={`${student.name} 학습 현황 자세히 보기`} title="학습 현황 자세히 보기"
                    to={`/students/${student.studentId}/learning?collectionId=${origin.collectionId}&from=progress`}
                    state={{ progress: { ...origin, sort, page: students.page, studentId: student.studentId } }}>
                    <ArrowUpRight size={17} aria-hidden="true" />
                  </Link></div>
                <span className={styles.sub}>{student.className}{student.risk && <span className={styles.risk} data-tone={riskTone(student.risk)}>{riskLabel(student)}</span>}</span>
              </th>
              <td className={styles.progressCell}><span className={styles.bar} aria-hidden="true"><i style={{ width: `${percent(student.progressRate)}%` }} /></span><span>{percent(student.progressRate)}%</span>{student.pendingReviewCount > 0 && <span className={styles.pendingCount}>검토 {student.pendingReviewCount}</span>}</td>
              {chapters.map(chapter => { const cell = byChapter.get(chapter.chapterId); const rate = cell?.completionRate ?? 0; const label = `${chapter.title}: ${cellLabel(rate, Boolean(cell?.pendingReview))}`; return <td key={chapter.chapterId} className={styles.cell}><span role="img" aria-label={label} title={label} className={styles.dot} data-level={heatLevel(rate)} data-pending={cell?.pendingReview || undefined} /></td>; })}
            </tr>;
          })}</tbody>
        </table>
      </div>
      <nav className={styles.pager} aria-label="진도표 페이지">
        <span role="status">{first}–{last} / {students.totalElements}명</span>
        <IconButton label="이전" type="button" disabled={loading || students.page === 0} onClick={() => onPage(students.page - 1)}><ChevronLeft aria-hidden="true" size={18} /></IconButton>
        <span>{students.page + 1} / {Math.max(1, students.totalPages)}</span>
        <IconButton label="다음" type="button" disabled={loading || students.page + 1 >= students.totalPages} onClick={() => onPage(students.page + 1)}><ChevronRight aria-hidden="true" size={18} /></IconButton>
      </nav>
    </>}
  </section>;
}
