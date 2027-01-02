import { collectionOwner, type LessonObjectiveAccess } from "./lesson-objective-draft";
import type { ObjectiveItem } from "../../entities/objective/model/objective";
import { useLocation } from "react-router-dom";
import { RefreshCw } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { Lesson } from "../../entities/models";
import type { LearningSort, LearningStudentRow, LessonLearningSummary, LessonListPage, LessonReviewQueueItem } from "../../entities/lesson/learning-summary";
import { LessonLearningContext } from "./lesson-learning-context";
import { LearningAttentionList, LearningReviewQueue } from "./LearningPriorityPanels";
import { LearningProgressTable } from "./LearningProgressTable";
import { LearningStudentPanel, type LearningPanelTarget } from "./LearningStudentPanel";
import { percent } from "./learning-display";
import styles from "./LessonLearningOverview.module.css";

const PAGE_SIZE = 25; const QUEUE_SIZE = 5;
const SHEET_QUERY = "(max-width: 1099px)";
const useSheetLayout = () => {
  const [sheet, setSheet] = useState(() => typeof window !== "undefined" && window.matchMedia(SHEET_QUERY).matches);
  useEffect(() => { const media = window.matchMedia(SHEET_QUERY); const update = () => setSheet(media.matches); media.addEventListener("change", update); return () => media.removeEventListener("change", update); }, []);
  return sheet;
};
type Load<T> = { data: T | null; loading: boolean; error: string };

export function LessonLearningOverview({ objectives, lessons, collectionId, classes, onOpenPage, emptyState }: { objectives?: LessonObjectiveAccess; lessons: Lesson[]; collectionId: string; classes: { id: string; name: string }[]; emptyState?: ReactNode; onOpenPage: (lessonId: string, unitId: string, studentId: string) => void }) {
  const { access } = useContext(LessonLearningContext);
  const { state } = useLocation();
  const previous = state?.progress?.collectionId === collectionId ? state.progress : null;
  const sheet = useSheetLayout();
  const [classId, setClassId] = useState<string>(previous?.classId ?? ""); const [queryInput, setQueryInput] = useState<string>(previous?.query ?? ""); const [query, setQuery] = useState<string>(previous?.query ?? "");
  const [sort, setSort] = useState<LearningSort>(previous?.sort ?? "RISK"); const [page, setPage] = useState<number>(previous?.page ?? 0); const [queuePage, setQueuePage] = useState(0);
  const [revision, setRevision] = useState(0); const [queueRetry, setQueueRetry] = useState(0);
  const [summary, setSummary] = useState<Load<LessonLearningSummary>>({ data: null, loading: true, error: "" });
  const [queue, setQueue] = useState<Load<LessonListPage<LessonReviewQueueItem>>>({ data: null, loading: true, error: "" });
  const [target, setTarget] = useState<LearningPanelTarget | null>(null);
  const [items, setItems] = useState<ObjectiveItem[] | null>([]);
  const load = objectives?.load;
  const active = Boolean(target);
  useEffect(() => {
    setItems([]);
    if (!active || !load) return;
    const controller = new AbortController();
    void load(collectionOwner(collectionId), controller.signal).then(result => {
      if (!controller.signal.aborted) setItems(result.items);
    }).catch(() => { if (!controller.signal.aborted) setItems(null); });
    return () => controller.abort();
  }, [collectionId, active, load, objectives?.scopeKey]);
  const returnFocus = useRef<HTMLElement | null>(null); const tableRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const next = queryInput.trim(); if (next === query) return;
    const timer = window.setTimeout(() => { setQuery(next); setPage(0); }, 300); return () => window.clearTimeout(timer);
  }, [queryInput, query]);
  useEffect(() => {
    const controller = new AbortController(); setSummary(current => ({ ...current, loading: true, error: "" }));
    if (!access) { setSummary({ data: null, loading: false, error: "학습 현황 서버에 연결하지 못했습니다." }); return; }
    void access.summary({ collectionId, classId, query, sort, page, size: PAGE_SIZE }, controller.signal)
      .then(data => { if (!controller.signal.aborted) setSummary({ data, loading: false, error: "" }); })
      .catch(cause => { if (!controller.signal.aborted) setSummary(current => ({ ...current, loading: false, error: cause instanceof Error ? cause.message : "학습 현황을 불러오지 못했습니다." })); });
    return () => controller.abort();
  }, [access, collectionId, classId, query, sort, page, revision]);
  useEffect(() => {
    const controller = new AbortController(); setQueue(current => ({ ...current, loading: true, error: "" }));
    if (!access) return;
    void access.reviewQueue({ collectionId, classId, page: queuePage, size: QUEUE_SIZE }, controller.signal)
      .then(data => { if (controller.signal.aborted) return; if (data.page > 0 && data.content.length === 0) setQueuePage(data.page - 1); setQueue({ data, loading: false, error: "" }); })
      .catch(cause => { if (!controller.signal.aborted) setQueue(current => ({ ...current, loading: false, error: cause instanceof Error ? cause.message : "검토 대기 답안을 불러오지 못했습니다." })); });
    return () => controller.abort();
  }, [access, collectionId, classId, queuePage, revision, queueRetry]);

  const restored = useRef(false);
  useEffect(() => {
    if (!previous || restored.current || !summary.data) return;
    restored.current = true;
    tableRef.current?.querySelector<HTMLAnchorElement>(`a[href^="/students/${CSS.escape(previous.studentId)}/learning"]`)?.focus();
  }, [previous, summary.data]);
  const open = (next: LearningPanelTarget, trigger: HTMLElement) => { returnFocus.current = trigger; setTarget(next); };
  const openStudent = (student: LearningStudentRow, trigger: HTMLElement) => {
    if (target?.studentId === student.studentId && !target.answerId) { close(); return; }
    open({ studentId: student.studentId, name: student.name, className: student.className, progressRate: student.progressRate, lastLearnedAt: student.lastLearnedAt, stalledAt: student.stalledAt }, trigger);
  };
  const close = () => {
    setTarget(null);
    const trigger = returnFocus.current;
    requestAnimationFrame(() => { if (trigger?.isConnected) trigger.focus(); else tableRef.current?.querySelector<HTMLElement>("[role='region']")?.focus(); });
  };
  const changeClass = (value: string) => { setClassId(value); setPage(0); setQueuePage(0); setTarget(null); };
  const data = summary.data;
  const filtered = Boolean(classId || query);
  const isEmpty = Boolean(emptyState) && data !== null && data.totals.targetStudentCount === 0 && !filtered;
  const totals = data?.totals;
  return <section className={styles.workspace} aria-label="학생 학습 현황">
    {!isEmpty && <div className={styles.toolbar}>
      <label className={styles.field}><span>수업</span><select value={classId} onChange={event => changeClass(event.target.value)}><option value="">전체 {classes.length}개 반</option>{classes.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      {totals && <dl className={styles.kpis} aria-label="학습 요약">
        <div><dt>대상</dt><dd>{totals.targetStudentCount}<span>명</span></dd></div>
        <div><dt>페이지 완료</dt><dd>{percent(totals.unitCompletionRate)}<span>%</span></dd></div>
        <div><dt>학습 중</dt><dd>{totals.learningStudentCount}<span>명</span></dd></div>
        <div><dt>미시작</dt><dd>{totals.notStartedCount}<span>명</span></dd></div>
        <div><dt>검토 대기</dt><dd>{totals.pendingReviewCount}<span>개</span></dd></div>
      </dl>}
      <label className={styles.field} data-grow><span>학생 이름 검색</span><input type="search" value={queryInput} onChange={event => setQueryInput(event.target.value)} placeholder="학생명" /></label>
      <IconButton label="새로고침" type="button" disabled={summary.loading} onClick={() => setRevision(value => value + 1)}><RefreshCw aria-hidden="true" size={18} /></IconButton>
    </div>}
    {summary.error && <p className={styles.alert} role="alert">{summary.error} 다시 불러오려면 새로고침을 눌러 주세요.</p>}
    {!data && !summary.error && <p role="status">학습 현황을 불러오고 있습니다.</p>}
    {isEmpty ? emptyState : data && <>
      <div className={styles.priority}>
        <LearningReviewQueue queue={queue} onPage={setQueuePage} onRetry={() => setQueueRetry(value => value + 1)}
          onOpen={(item, trigger) => open({ studentId: item.studentId, name: item.studentName, className: item.className, chapterId: item.lessonId, answerId: item.answerId, ...rowFields(data, item.studentId) }, trigger)} />
        <LearningAttentionList students={data.attentionStudents.content} total={data.attentionStudents.totalElements} onOpen={openStudent} />
      </div>
      <div className={styles.board} ref={tableRef} data-open={Boolean(target && !sheet) || undefined}>
        <LearningProgressTable origin={{ collectionId, classId, query }} students={data.students} chapters={data.chapters} sort={sort} onSort={value => { setSort(value); setPage(0); }} onPage={setPage} selectedId={target?.studentId ?? ""} onSelect={openStudent} loading={summary.loading} />
        {target && <LearningStudentPanel items={items} key={target.studentId} collectionId={collectionId} target={target} chapters={data.chapters} lessons={lessons} revision={revision} sheet={sheet} onClose={close} onOpenPage={onOpenPage} onReviewed={() => setRevision(value => value + 1)} />}
      </div>
    </>}
  </section>;
}
const rowFields = (data: LessonLearningSummary, studentId: string) => {
  const row = [...data.students.content, ...data.attentionStudents.content].find(item => item.studentId === studentId);
  return row ? { progressRate: row.progressRate, lastLearnedAt: row.lastLearnedAt, stalledAt: row.stalledAt } : {};
};
