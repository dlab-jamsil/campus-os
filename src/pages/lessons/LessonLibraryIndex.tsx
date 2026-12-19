import { RotateCcw } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import type { CourseDefinition, Lesson, RoadmapGroup } from "../../entities/models";
import { LESSON_LIBRARY_PAGE_SIZE, type LessonLibraryAccess, type LessonLibraryQuery, type LessonLibrarySort, type LessonLibraryStatus, type LessonLibrarySummary } from "../../entities/lesson/library-summary";
import { CoursePicker, type CoursePickerScope } from "../../features/lessons/CoursePicker";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { Pagination } from "../../shared/ui/Pagination";
import { SegmentedControl } from "../../shared/ui/SegmentedControl";
import { LessonLibraryAttention } from "./LessonLibraryAttention";
import { LearningSites, matchingSites } from "./LearningSites";
import { EmptyLessonLibrary } from "./LessonLibraryNotices";
import { LessonLibraryRows } from "./LessonLibraryRows";
import styles from "./LessonLibraryIndex.module.css";

type Props = {
  access: LessonLibraryAccess;
  courses: CourseDefinition[];
  tracks: RoadmapGroup[];
  showMineFilter: boolean;
  /** 교안 생성·게시·삭제 뒤 목록을 다시 불러오기 위한 값입니다. */
  revision: unknown;
  externalLessons: Lesson[];
  onEditExternal?: (lesson: Lesson) => void;
  initialQuery?: string;
  onOpen: (input: { collection?: string; external?: string; view?: string }) => void;
};

const statusOptions: { value: Lowercase<LessonLibraryStatus>; label: string }[] = [
  { value: "all", label: "전체" }, { value: "published", label: "게시" }, { value: "draft", label: "초안" }, { value: "attention", label: "확인 필요" },
];
const sortOptions: { value: LessonLibrarySort; label: string }[] = [{ value: "UPDATED_DESC", label: "최근 수정순" }, { value: "TITLE", label: "이름순" }];
const LIST_KEYS = ["q", "course", "status", "sort", "p"] as const;

export function LessonLibraryIndex({ access, courses, tracks, showMineFilter, revision, externalLessons, onEditExternal, initialQuery, onOpen }: Props) {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const selectedCourse = params.get("course");
  const course = !selectedCourse || (selectedCourse === "mine" && !showMineFilter) ? "all" : selectedCourse;
  const statusParam = statusOptions.find(option => option.value === params.get("status"))?.value ?? "all";
  const sort = sortOptions.find(option => option.value === params.get("sort"))?.value ?? "UPDATED_DESC";
  const page = Math.max(0, Number.parseInt(params.get("p") ?? "1", 10) - 1 || 0);
  const queryText = params.get("q") ?? initialQuery ?? "";
  const externalTab = params.get("list") === "external";
  const query = useMemo<LessonLibraryQuery>(() => ({
    query: queryText,
    courseId: course === "mine" || course === "all" ? null : course,
    scope: course === "mine" ? "MINE" : "ALL",
    status: statusParam.toUpperCase() as LessonLibraryStatus,
    sort, page, size: LESSON_LIBRARY_PAGE_SIZE,
  }), [queryText, course, statusParam, sort, page]);

  const update = useCallback((changes: Partial<Record<(typeof LIST_KEYS)[number] | "list", string | null>>, replace = false) => {
    setParams(current => {
      const next = new URLSearchParams(current);
      Object.entries(changes).forEach(([key, value]) => { if (value) next.set(key, value); else next.delete(key); });
      if (!("p" in changes)) next.delete("p");
      return next;
    }, { replace });
  }, [setParams]);

  const [search, setSearch] = useState(queryText);
  useEffect(() => setSearch(queryText), [queryText]);
  useEffect(() => {
    if (search === queryText) return;
    const timer = window.setTimeout(() => update({ q: search.trim() ? search : null }, true), 300);
    return () => window.clearTimeout(timer);
  }, [search, queryText, update]);

  const [data, setData] = useState<LessonLibrarySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(null);
    access.summary(query, controller.signal)
      .then(next => { if (!controller.signal.aborted) setData(next); })
      .catch(() => { if (!controller.signal.aborted) setError(new Error("교안 목록을 불러오지 못했습니다.")); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [access, query, revision, retryKey]);
  useEffect(() => {
    if (data && data.totalPages > 0 && page >= data.totalPages) update({ p: String(data.totalPages) }, true);
  }, [data, page, update]);

  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const openOldestReview = async () => {
    setReviewBusy(true); setReviewError("");
    try {
      const target = await access.oldestPendingReview();
      if (target) onOpen({ collection: target.collectionId, view: "learning" });
      else { setReviewError("검토 대기 답안이 없습니다. 목록을 새로 불러옵니다."); setRetryKey(value => value + 1); }
    } catch {
      setReviewError("검토 대기 답안을 불러오지 못했습니다. 다시 시도해 주세요.");
    } finally { setReviewBusy(false); }
  };

  const scopes = useMemo<CoursePickerScope[]>(() => showMineFilter
    ? [{ value: "mine", label: "내 반 과정", description: "담당 반 과정에 연결된 교안" }, { value: "all", label: "과정 전체" }]
    : [{ value: "all", label: "과정 전체" }], [showMineFilter]);
  const filtered = Boolean(queryText.trim()) || statusParam !== "all" || (course !== "mine" && course !== "all");
  const resetFilters = () => update({ q: null, status: null, course: null });
  const total = data?.totalElements ?? 0;
  const start = total ? (data?.page ?? 0) * LESSON_LIBRARY_PAGE_SIZE + 1 : 0;
  const end = data ? Math.min(total, start + data.content.length - 1) : 0;

  return <div className={styles.index} data-testid="lesson-library-index">
    {data && <LessonLibraryAttention attention={data.attention} onReview={() => void openOldestReview()} onShowAttention={() => update({ status: "attention", list: null })} onShowVisibility={() => navigate("/lessons?view=links&links=attention")} reviewBusy={reviewBusy} reviewError={reviewError} />}
    <nav aria-label="교안 목록 구분" className={styles.tabs}>
      <button aria-current={!externalTab ? "page" : undefined} onClick={() => update({ list: null })} type="button">교안{data && <em>{total}</em>}</button>
      <button aria-current={externalTab ? "page" : undefined} onClick={() => update({ list: "external" })} type="button">외부 자료<em>{matchingSites(externalLessons, search).length}</em></button>
    </nav>
    {externalTab ? <>
      <label className={styles.search}><span className="sr-only">외부 자료 검색</span><input onChange={event => setSearch(event.target.value)} placeholder="이름, 설명, 주소로 검색" type="search" value={search} /></label>
      <LearningSites staff showEmpty query={search} onEdit={onEditExternal} lessons={externalLessons} />
    </> : <>
      <div className={styles.toolbar} role="search" aria-label="교안 찾기">
        <label className={styles.search}><span className="sr-only">교안 검색</span><input onChange={event => setSearch(event.target.value)} placeholder="교안 이름으로 검색" type="search" value={search} /></label>
        <div className={styles.course}><CoursePicker ariaLabel="과정 선택" courses={courses} onChange={value => update({ course: value === "all" ? null : value })} scopes={scopes} tracks={tracks} value={course} /></div>
        <div className={styles.status}><SegmentedControl ariaLabel="교안 상태" onChange={value => update({ status: value === "all" ? null : value })} options={statusOptions} value={statusParam} /></div>
        <label className={styles.sort}><span className="sr-only">정렬</span><select onChange={event => update({ sort: event.target.value === "UPDATED_DESC" ? null : event.target.value })} value={sort}>{sortOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
      </div>
      {error ? <AsyncStateNotice error={error} isLoading={false} isPending={false} onRetry={() => setRetryKey(value => value + 1)} />
        : !data ? <AsyncStateNotice error={null} isLoading isPending={false} />
        : data.content.length === 0 ? <LibraryEmpty filtered={filtered} mine={query.scope === "MINE"} onReset={resetFilters} onShowAll={() => update({ course: null })} />
        : <section aria-busy={loading} aria-label="교안" className={styles.list}>
          <LessonLibraryRows items={data.content} onOpen={id => onOpen({ collection: id })} />
          <div className={styles.pager}>
            <span role="status">{start}–{end} / {total}개</span>
            <Pagination disabled={loading} label="교안 페이지" onPageChange={next => update({ p: next ? String(next + 1) : null })} page={data.page} totalPages={data.totalPages} />
          </div>
        </section>}
    </>}
  </div>;
}

function LibraryEmpty({ filtered, mine, onReset, onShowAll }: { filtered: boolean; mine: boolean; onReset: () => void; onShowAll: () => void }) {
  if (filtered) return <div className={styles.empty} role="status"><strong>조건에 맞는 교안이 없습니다.</strong><IconButton label="검색·필터 지우기" onClick={onReset} type="button"><RotateCcw aria-hidden="true" size={17} /></IconButton></div>;
  if (mine) return <div className={styles.empty} role="status"><strong>내 반 과정에 연결된 교안이 없습니다.</strong><span>담당 반의 과정에 교안이 연결되면 여기에 보입니다.</span><button className="ghost-button" onClick={onShowAll} type="button">과정 전체 보기</button></div>;
  return <EmptyLessonLibrary searching={false} student={false} />;
}
