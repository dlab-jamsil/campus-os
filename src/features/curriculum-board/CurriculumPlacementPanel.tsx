import { currentNodes } from "../../entities/curriculum/current-nodes";
import { ChevronLeft, ChevronRight, History, Pencil, RefreshCw } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { PlacementSummaryCounts, usePlacementRoster } from "./PlacementSummaryCounts";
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
import styles from "./CurriculumPlacementPanel.module.css";

export type PlacementDirectory = {
  items: StudentDirectoryItem[];
  /** 학생 관리에서 고른 학생. 바로 열리는 배치 창의 제목에 이름을 쓴다. */
  selected?: { id: string; name: string } | null;
};
type Props = {
  /** 학생 화면의 '수강 현황에서 위치 바꾸기'로 들어오면 그 학생의 배치 창을 바로 연다. */
  focus?: { studentId: string; studentName: string | null; onDone: () => void } | null;
  stageNames?: Record<string, string>; onLoadSummary: (filter: PlacementSummaryFilter, signal?: AbortSignal) => Promise<PlacementSummary>; board: CurriculumPublished; onLoad: (id: string, signal?: AbortSignal) => Promise<CurriculumPlacement>; onSave: (items: CurriculumBatchInput) => Promise<CurriculumPlacement[]>; onOpen: (placement: CurriculumPlacement) => void; onLoadAssessments?: (studentId: string, signal?: AbortSignal) => Promise<AssessmentAssignment[]> };
export function CurriculumPlacementPanel({ focus, stageNames = {}, onLoadSummary, board, onLoad, onSave, onOpen, onLoadAssessments }: Props) {
  const [summaryRefresh, setSummaryRefresh] = useState(0);
  const [placements, setPlacements] = useState<Record<string, CurriculumPlacement>>({});
  const [selected, setSelected] = useState<string[]>([]); const [editing, setEditing] = useState<string[] | null>(null);
  const [loading, setLoading] = useState(false); const [error, setError] = useState(""); const [bulk, setBulk] = useState(false);
  const roster = usePlacementRoster(onLoadSummary, summaryRefresh);
  const visible = roster.members;
  const ids = visible.map(s => s.id).join(",");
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
  const assessmentQuery = useKeyedResources(onLoadAssessments ? "placements" : null, visible.map(s => s.id), onLoadAssessments ?? null);
  const assessments = useMemo(() => Object.fromEntries(Object.entries(assessmentQuery.data).map(([id, items]) => [id, latestAssessment(items)])), [assessmentQuery.data]);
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
  return <section className={styles.panel} aria-label="수강 현황">
    <div className={styles.layout}>
    <PlacementSummaryCounts board={board} roster={roster} retry={() => setSummaryRefresh(n => n + 1)} />
    <div className={styles.main}>
    <div className={styles.toolbar}>
      <input type="search" aria-label="학생 검색" value={roster.keyword} onChange={e => roster.search(e.target.value)} placeholder="학생 이름" />
      <button type="button" className="ghost-button" aria-pressed={bulk} onClick={() => { setBulk(!bulk); setSelected([]); }}>{bulk ? "편집 종료" : "일괄 편집"}</button>
      <IconButton label="다시 불러오기" type="button" disabled={loading || roster.pending} onClick={() => { setSummaryRefresh(n => n + 1); void reload().catch(() => undefined); }}><RefreshCw size={17} aria-hidden="true" /></IconButton>
    </div>
    {error && <p role="alert">{error}</p>}
    <div className={styles.tableScroll} aria-busy={loading || roster.pending}><table><caption className="sr-only">학생별 커리큘럼 위치와 진단 기록</caption><thead><tr>{bulk && <th><span className="sr-only">선택</span></th>}<th>학생</th><th>현재 과정·단계</th><th>단계 시작</th><th>진단·테스트</th><th>관리</th></tr></thead><tbody>{visible.map(student => {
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
      return <tr key={student.id}>{bulk && <td><input aria-label={`${student.name} 선택`} type="checkbox" disabled={!p || loading} checked={selected.includes(student.id)} onChange={() => setSelected(items => items.includes(student.id) ? items.filter(id => id !== student.id) : [...items, student.id])} /></td>}<td className={styles.student}><strong>{student.name}</strong><span>{student.grade}</span></td><td>{p ? titles.length ? titles : "미배치" : loading ? "확인 중" : "위치 확인 필요"}{p?.levelUp && <LevelUpProgress currentIds={ids} value={p.levelUp} board={board} />}{p?.nextNodeId && !p.levelUp && !ids.some(id => id === p.nextNodeId) && <span>다음 {board.content.courses.find(c => c.id === p.nextNodeId)?.title ?? "미지정"}</span>}{p && p.completedNodeIds.length > 0 && <span>마친 과정 {p.completedNodeIds.map(id => board.content.courses.find(c => c.id === id)?.title ?? "이전 과정").join(", ")}</span>}{p?.legacyCurrentStageId && <span>기존 학습 이력 유지</span>}</td><td className={styles.date}>{p?.currentNodeId ? formatKoreaShortDate(started) ?? <span className={styles.muted}>기록 없음</span> : <span className={styles.muted}>—</span>}</td><td><div className={styles.assessment}>{assessmentCell(student.id)}</div></td><td><div className={styles.actions}><IconButton type="button" label={`${student.name} 배치`} disabled={!p || loading} onClick={() => setEditing([student.id])}><Pencil size={16} aria-hidden="true" /></IconButton><IconButton type="button" label="위치·이력 보기" disabled={!p} onClick={() => p && onOpen(p)}><History size={17} aria-hidden="true" /></IconButton></div></td></tr>;
    })}</tbody></table>
    {roster.pending && <div className={styles.skeleton} role="status" aria-label="수강 현황 조회 중" />}
    {!visible.length && !roster.pending && !roster.failed && <p className={styles.tableEmpty}>조건에 맞는 학생이 없습니다.</p>}</div>
    {roster.totalPages > 1 && <div className={styles.pages}>
      <IconButton label="이전" type="button" disabled={!roster.page} onClick={() => roster.setPage(roster.page - 1)}><ChevronLeft aria-hidden="true" size={18} /></IconButton>
      <span>{roster.page + 1} / {roster.totalPages}</span>
      <IconButton label="다음" type="button" disabled={roster.page + 1 >= roster.totalPages} onClick={() => roster.setPage(roster.page + 1)}><ChevronRight aria-hidden="true" size={18} /></IconButton>
    </div>}
    </div></div>
    {selected.length > 0 && <div className={styles.bulk}><strong>{selected.length}명 선택됨</strong><button className="primary-button" type="button" disabled={roster.pending || loading || selectedPlacements.length !== selected.length} onClick={() => setEditing(selected)}>단계·레벨업 배치</button></div>}
    {focused && focus && <PlacementForm board={board} placements={[focused]} studentName={focus.studentName} onSave={save} onReload={() => loadFocused()} onClose={() => { setFocused(null); focus.onDone(); }} />}
    {editingPlacements.length > 0 && <PlacementForm board={board} placements={editingPlacements} onSave={save} onReload={reload} onClose={() => setEditing(null)} />}
  </section>;
}
