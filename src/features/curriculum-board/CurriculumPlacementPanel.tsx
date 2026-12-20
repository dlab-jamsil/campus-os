import { currentNodes } from "../../entities/curriculum/current-nodes";
import { ChevronLeft, ChevronRight, History, RefreshCw } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { PlacementSummaryCounts } from "./PlacementSummaryCounts";
import { LevelUpProgress } from "./LevelUpProgress";
import type { PlacementSummary, PlacementSummaryFilter } from "../../entities/curriculum/level-up";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { StudentDirectoryItem } from "../../entities/student/api/student-directory-mapper";
import type { CurriculumBatchInput, CurriculumPlacement, CurriculumPublished } from "../../entities/curriculum/models";
import { latestAssessment, stageStartedAt } from "../../entities/curriculum/placement-summary";
import type { AssessmentAssignment } from "../../entities/testing/assessment-models";
import { useKeyedResources } from "../../shared/lib/keyed-resources";
import { formatKoreaShortDate } from "../../shared/lib/korea-date";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { PlacementForm } from "./PlacementForm";
import { UnplacedStudentsPanel } from "./UnplacedStudentsPanel";
import styles from "./CurriculumPlacementPanel.module.css";

export type PlacementDirectory = {
  filters?: PlacementSummaryFilter;
  items: StudentDirectoryItem[]; isLoading: boolean; error: Error | null; keyword: string; page: number; totalPages: number;
  onSearch: (text: string) => void; onPage: (page: number) => void; onRetry: () => void;
  /** 학생 관리에서 고른 학생. 바로 열리는 배치 창의 제목에 이름을 쓴다. */
  selected?: { id: string; name: string } | null;
};
type Props = {
  /** 학생 화면의 '학생 배치에서 위치 바꾸기'로 들어오면 그 학생의 배치 창을 바로 연다. */
  focus?: { studentId: string; studentName: string | null; onDone: () => void } | null;
  stageNames?: Record<string, string>; onLoadSummary: (filter: PlacementSummaryFilter, signal?: AbortSignal) => Promise<PlacementSummary>; board: CurriculumPublished; directory: PlacementDirectory; onLoad: (id: string, signal?: AbortSignal) => Promise<CurriculumPlacement>; onSave: (items: CurriculumBatchInput) => Promise<CurriculumPlacement[]>; onOpen: (placement: CurriculumPlacement) => void; onLoadAssessments?: (studentId: string, signal?: AbortSignal) => Promise<AssessmentAssignment[]> };
export function CurriculumPlacementPanel({ focus, stageNames = {}, onLoadSummary, board, directory, onLoad, onSave, onOpen, onLoadAssessments }: Props) {
  const [summaryRefresh, setSummaryRefresh] = useState(0);
  const [placements, setPlacements] = useState<Record<string, CurriculumPlacement>>({});
  const [selected, setSelected] = useState<string[]>([]); const [editing, setEditing] = useState<string[] | null>(null);
  const [loading, setLoading] = useState(false); const [error, setError] = useState(""); const [filter, setFilter] = useState("all");
  const ids = directory.items.map(s => s.id).join(",");
  const reload = useCallback(async (signal?: AbortSignal) => {
    setLoading(true); setError("");
    try {
      const results = await Promise.allSettled(ids.split(",").filter(Boolean).map(id => onLoad(id, signal)));
      if (signal?.aborted) return;
      const loaded = results.flatMap(result => result.status === "fulfilled" ? [result.value] : []);
      setPlacements(previous => ({ ...previous, ...Object.fromEntries(loaded.map(p => [p.studentId, p])) }));
      if (results.some(result => result.status === "rejected")) { setError("일부 학생 위치를 불러오지 못했습니다. 해당 학생은 배치할 수 없습니다."); throw new Error("위치 조회 실패"); }
    } finally { if (!signal?.aborted) setLoading(false); }
  }, [ids, onLoad]);
  useEffect(() => { const controller = new AbortController(); setSelected([]); setPlacements({}); void reload(controller.signal).catch(() => undefined); return () => controller.abort(); }, [reload]);
  const [focused, setFocused] = useState<CurriculumPlacement | null>(null);
  const focusId = focus?.studentId;
  const loadFocused = useCallback(async (signal?: AbortSignal) => { if (focusId) { const p = await onLoad(focusId, signal); if (!signal?.aborted) setFocused(p); } }, [focusId, onLoad]);
  useEffect(() => { const controller = new AbortController(); setFocused(null); void loadFocused(controller.signal).catch(() => { if (!controller.signal.aborted) setError("해당 학생의 위치를 불러오지 못했습니다. 목록에서 학생을 찾아 배치해 주세요."); }); return () => controller.abort(); }, [loadFocused]);
  const assessmentQuery = useKeyedResources(onLoadAssessments ? "placements" : null, directory.items.map(s => s.id), onLoadAssessments ?? null);
  const assessments = useMemo(() => Object.fromEntries(Object.entries(assessmentQuery.data).map(([id, items]) => [id, latestAssessment(items)])), [assessmentQuery.data]);
  const unplaced = directory.items.filter(s => placements[s.id] && !currentNodes(placements[s.id]).length);
  const visible = directory.items.filter(s => filter === "all" || (placements[s.id] && (filter === "none" ? !currentNodes(placements[s.id]).length : currentNodes(placements[s.id]).some(id => id === filter))));
  const selectedPlacements = selected.flatMap(id => placements[id] ? [placements[id]] : []);
  const editingPlacements = (editing ?? []).flatMap(id => placements[id] ? [placements[id]] : []);
  const save = async (items: CurriculumBatchInput) => {
    const result = await onSave(items); setSummaryRefresh(n => n + 1); setPlacements(previous => ({ ...previous, ...Object.fromEntries(result.map(p => [p.studentId, p])) })); setSelected(items => items.filter(id => !result.some(p => p.studentId === id))); return result;
  };
  const assessmentCell = (studentId: string) => {
    if (!onLoadAssessments) return <span className={styles.muted}>조회 권한 없음</span>;
    if (assessmentQuery.failed.includes(studentId)) return <span className={styles.muted}>확인 불가</span>;
    if (!(studentId in assessments)) return <span className={styles.muted}>{assessmentQuery.isLoading ? "확인 중" : "—"}</span>;
    const summary = assessments[studentId];
    return summary ? <><span className={styles.assessmentTitle}>{summary.title}</span><StatusBadge status={summary.label} tone={summary.tone} />{summary.score != null && summary.maximumScore != null && <span>점수 {summary.score}/{summary.maximumScore}</span>}{summary.recommendedStageId && stageNames[summary.recommendedStageId] && <span>추천 단계: {stageNames[summary.recommendedStageId]}</span>}</> : <span className={styles.muted}>진단 전</span>;
  };
  return <section className={styles.panel} aria-label="학생 배치">
    <PlacementSummaryCounts board={board} filter={directory.filters ?? { keyword: directory.keyword }} refresh={summaryRefresh} load={onLoadSummary} />
    <div className={styles.toolbar}><label>학생 검색<input value={directory.keyword} onChange={e => directory.onSearch(e.target.value)} placeholder="학생 이름" /></label><label>현재 페이지 과정<select value={filter} onChange={e => { setFilter(e.target.value); setSelected([]); }}><option value="all">전체 과정</option><option value="none">미배치</option>{board.content.courses.map(c => <option value={c.id} key={c.id}>{c.title}</option>)}</select></label><IconButton label="다시 불러오기" type="button" disabled={loading} onClick={() => { directory.onRetry(); setSummaryRefresh(n => n + 1); void reload().catch(() => undefined); }}><RefreshCw size={17} aria-hidden="true" /></IconButton></div>
    {(error || directory.error) && <p role="alert">{error || directory.error?.message}</p>}
    {(loading || directory.isLoading) && <p role="status">학생 위치를 불러오는 중입니다.</p>}
    <div className={unplaced.length ? styles.layout : styles.main}><div className={styles.main}><div className={styles.tableScroll}><table><caption className="sr-only">학생별 커리큘럼 위치와 진단 기록</caption><thead><tr><th><span className="sr-only">선택</span></th><th>학생</th><th>현재 과정·단계</th><th>단계 시작</th><th>진단·테스트</th><th>이력</th></tr></thead><tbody>{visible.map(student => {
      const p = placements[student.id]; const ids = currentNodes(p); const started = p ? stageStartedAt(p) : null;
      const titles = ids.map(id => {
        const course = board.content.courses.find(c => c.id === id);
        const stage = id === p.currentNodeId && p.currentStageIndex != null ? course?.stages?.[p.currentStageIndex]?.name : null;
        const automatic = p.enrolledNodeIds?.includes(id);
        return <div className={styles.position} key={id}>
          <small data-auto={Boolean(automatic)}>{automatic ? "수강 중" : "직접 지정"}</small>
          <strong>{[course?.title, stage].filter(Boolean).join(" · ")}</strong>
        </div>;
      });
      return <tr key={student.id}><td><input aria-label={`${student.name} 선택`} type="checkbox" disabled={!p || loading} checked={selected.includes(student.id)} onChange={() => setSelected(items => items.includes(student.id) ? items.filter(id => id !== student.id) : [...items, student.id])} /></td><td className={styles.student}><strong>{student.name}</strong><span>{student.grade}</span></td><td>{p ? titles.length ? titles : "미배치" : "위치 확인 필요"}{p?.levelUp && <LevelUpProgress currentIds={ids} value={p.levelUp} board={board} />}{p?.nextNodeId && !p.levelUp && !ids.some(id => id === p.nextNodeId) && <span>다음 {board.content.courses.find(c => c.id === p.nextNodeId)?.title ?? "미지정"}</span>}{p && p.completedNodeIds.length > 0 && <span>마친 과정 {p.completedNodeIds.map(id => board.content.courses.find(c => c.id === id)?.title ?? id).join(", ")}</span>}{p?.legacyCurrentStageId && <span>기존 학습 이력 유지</span>}</td><td className={styles.date}>{p?.currentNodeId ? formatKoreaShortDate(started) ?? <span className={styles.muted}>기록 없음</span> : <span className={styles.muted}>—</span>}</td><td><div className={styles.assessment}>{assessmentCell(student.id)}</div></td><td><IconButton type="button" label="위치·이력 보기" disabled={!p} onClick={() => p && onOpen(p)}><History size={17} aria-hidden="true" /></IconButton></td></tr>;
    })}</tbody></table>
    {!visible.length && !loading && !directory.isLoading && <p className={styles.tableEmpty}>조건에 맞는 학생이 없습니다.</p>}</div>
    <div className={styles.toolbar}><IconButton label="이전" type="button" disabled={directory.page === 0} onClick={() => directory.onPage(directory.page - 1)}><ChevronLeft aria-hidden="true" size={18} /></IconButton><span>{directory.page + 1} / {Math.max(1, directory.totalPages)}</span><IconButton label="다음" type="button" disabled={directory.page + 1 >= directory.totalPages} onClick={() => directory.onPage(directory.page + 1)}><ChevronRight aria-hidden="true" size={18} /></IconButton></div></div>
    {unplaced.length > 0 && <UnplacedStudentsPanel students={unplaced} assessments={assessments} assessmentFailed={assessmentQuery.failed} isLoading={loading || directory.isLoading} disabled={loading} onPlace={id => setEditing([id])} />}</div>
    {selected.length > 0 && <div className={styles.bulk}><strong>{selected.length}명 선택됨</strong><button className="primary-button" type="button" disabled={loading || selectedPlacements.length !== selected.length} onClick={() => setEditing(selected)}>단계·레벨업 배치</button></div>}
    {focused && focus && <PlacementForm board={board} placements={[focused]} studentName={focus.studentName} onSave={save} onReload={() => loadFocused()} onClose={() => { setFocused(null); focus.onDone(); }} />}
    {editingPlacements.length > 0 && <PlacementForm board={board} placements={editingPlacements} onSave={save} onReload={reload} onClose={() => setEditing(null)} />}
  </section>;
}
