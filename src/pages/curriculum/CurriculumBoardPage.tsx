import { LevelUpConditionEditor } from "../../features/curriculum-board/LevelUpConditionEditor";
import { RefreshCw } from "lucide-react";
import { useEffect, useId, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import type { CourseDefinition } from "../../entities/models";
import type { CurriculumDraft, CurriculumNodeId, CurriculumPlacement } from "../../entities/curriculum/models";
import type { CurriculumWorkspace } from "../../entities/curriculum/workspace";
import { CurriculumBoard } from "../../features/curriculum-board/CurriculumBoard";
import { CurriculumDetail } from "../../features/curriculum-board/CurriculumDetail";
import { PublicCurriculumLink } from "../../features/curriculum-board/PublicCurriculumLink";
import { CurriculumEditor } from "../../features/curriculum-board/CurriculumEditor";
import { CurriculumPlacementPanel, type PlacementDirectory } from "../../features/curriculum-board/CurriculumPlacementPanel";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { IconButton } from "../../shared/ui/IconButton";
import { Modal } from "../../shared/ui/Modal";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { useCommandFeedback } from "../../shared/lib/command-feedback";
import { isApiError } from "../../shared/api/api-error";
import styles from "./CurriculumBoardPage.module.css";

type Props = { stageNames?: Record<string, string>; publicPath?: string; canReadCatalog?: boolean; workspace: CurriculumWorkspace; courses: CourseDefinition[]; coursesError: Error | null; onRetryCourses: () => void; directory: PlacementDirectory; legacy?: ReactNode; onNotify: (text: string) => void };
export function CurriculumBoardPage({ workspace: w, courses, coursesError, onRetryCourses, directory, legacy, onNotify, canReadCatalog, publicPath, stageNames }: Props) {
  const [params, setParams] = useSearchParams(); const confirm = useConfirmation(); const feedback = useCommandFeedback();
  const [localDraft, setLocalDraft] = useState<CurriculumDraft | null>(null);
  const [error, setError] = useState(""); const [conflict, setConflict] = useState(false);
  const [preview, setPreview] = useState(false); const [inspected, setInspected] = useState<CurriculumPlacement | null>(null);
  const requestedView = params.get("view");
  const view = requestedView === "placements" && w.canPlace ? "placements" : requestedView === "published" ? "published" : "board";
  const working = localDraft ?? w.draftQuery.data;
  const dirty = !!localDraft && JSON.stringify(localDraft) !== JSON.stringify(w.draftQuery.data);
  const { confirmDiscard } = useUnsavedChanges(dirty, (from, to) => from.pathname !== to.pathname || new URLSearchParams(from.search).get("view") !== new URLSearchParams(to.search).get("view"));
  const draftMode = w.canEdit && view !== "published" && view !== "placements";
  const board = draftMode ? working : w.publishedQuery.data;
  const query = draftMode ? w.draftQuery : w.publishedQuery;
  const nodeId = board?.content.courses.find(c => c.id === params.get("node"))?.id;
  const editing = !!nodeId && params.get("edit") === "1" && draftMode;
  const pending = w.commands.save.isPending || w.commands.publish.isPending;
  const samePublished = !!working && !dirty && working.revision > 0 && working.publishedRevision === working.revision;
  const publishHintId = useId();
  const open = (id: CurriculumNodeId, section = "content") => { const next = new URLSearchParams(params); next.set("node", id); next.set("section", section); next.delete("edit"); setParams(next); };
  const close = () => { const next = new URLSearchParams(params); next.delete("node"); next.delete("edit"); next.delete("section"); setParams(next); setPreview(false); };
  const edit = () => { const next = new URLSearchParams(params); next.set("edit", "1"); setParams(next); };
  const retry = () => { query.retry(); w.timetableQuery.retry(); w.contestsQuery.retry(); onRetryCourses(); };
  const handleError = (cause: unknown) => {
    feedback?.handled(cause);
    if (isApiError(cause) && cause.status === 409) { setConflict(true); setError("다른 변경이 먼저 저장되거나 게시되었습니다. 작성 내용은 유지됩니다. 최신 초안을 확인한 뒤 다시 편집해 주세요."); }
    else setError(isApiError(cause) && cause.status === 403 ? "편집 권한이 변경되었습니다. 작성 내용을 확인하고 관리자에게 문의해 주세요." : "저장하지 못했습니다. 작성 내용은 유지됩니다. 입력과 연결을 확인하고 다시 시도해 주세요.");
  };
  const save = async () => {
    if (!working || pending) return;
    setError("");
    try { const saved = await w.commands.save.execute({ revision: working.revision, content: working.content, bindings: working.bindings }); setLocalDraft(saved); setConflict(false); onNotify("초안을 저장했습니다. 게시 전에는 학생 화면에 반영되지 않습니다."); }
    catch (cause) { handleError(cause); }
  };
  const publish = async () => {
    if (!working || dirty || pending) return;
    if (!await confirm({ title: "커리큘럼을 게시할까요?", description: "저장한 초안의 내용과 수업·대회 연결이 학생과 보호자의 커리큘럼에 반영됩니다. 학생의 위치와 기존 학습 이력은 유지됩니다.", confirmLabel: "게시", destructive: false })) return;
    setError("");
    try { const saved = await w.commands.publish.execute({ revision: working.revision, publishedRevision: working.publishedRevision }); setLocalDraft(saved); setConflict(false); onNotify("커리큘럼을 게시했습니다."); }
    catch (cause) { handleError(cause); }
  };
  const studentId = params.get("student");
  // 배치 보기에서는 패널이 그 학생의 배치 창을 연다. 다른 보기에서는 위치·이력을 읽는다.
  useEffect(() => {
    if (!studentId || !w.canPlace || view === "placements") return;
    const controller = new AbortController();
    w.loadPlacement(studentId, controller.signal).then(p => { if (!controller.signal.aborted) setInspected(p); }).catch(() => { if (!controller.signal.aborted) setError("해당 학생의 위치를 조회할 수 없습니다."); });
    return () => controller.abort();
  }, [studentId, w.canPlace, w.loadPlacement, view]);
  const linkedContests = draftMode && working ? working.bindings.flatMap(binding => (w.contestsQuery.data ?? []).filter(c => binding.contestIds.includes(c.id) && c.status !== "DRAFT").map(c => ({ nodeId: binding.nodeId, contestId: c.id, name: c.name, summary: c.summary, officialUrl: c.officialUrl }))) : w.publishedQuery.data?.linkedContests ?? [];
  const changeView = (next: string) => confirmDiscard(() => { setLocalDraft(null); setError(""); setConflict(false); setParams(next === "board" ? {} : { view: next }); });
  return <section className={styles.page}>
    <div className={styles.toolbar}>{(w.canEdit || w.canPlace) && <nav aria-label="커리큘럼 보기"><button className="ghost-button" aria-pressed={view === "board"} type="button" onClick={() => changeView("board")}>과정 보드</button>{w.canEdit && <button className="ghost-button" aria-pressed={view === "published"} type="button" onClick={() => changeView("published")}>게시본 보기</button>}{w.canPlace && <button className="ghost-button" aria-pressed={view === "placements"} type="button" onClick={() => changeView("placements")}>학생 배치</button>}</nav>}<div className={styles.toolbarActions}>{canReadCatalog && <Link to="?view=catalog">수업 기준정보</Link>}<IconButton disabled={pending} label="다시 불러오기" onClick={retry}><RefreshCw aria-hidden="true" size={16} /></IconButton></div></div>
    {w.canEdit && publicPath && <PublicCurriculumLink path={publicPath} published={working?.publishedRevision != null} />}
    {draftMode && working && <div className={styles.draftBar}><span>{dirty ? "저장하지 않은 변경" : `초안 ${working.revision}` } · {working.publishedRevision == null ? "아직 게시하지 않음" : `게시본 ${working.publishedRevision}`}</span><div>{samePublished && <span className={styles.publishHint} id={publishHintId}>게시본과 같음</span>}<button className="ghost-button" type="submit" form="curriculum-draft" disabled={pending || conflict || (!dirty && working.revision > 0)}>{w.commands.save.isPending ? "저장 중" : "초안 저장"}</button><button aria-describedby={samePublished ? publishHintId : undefined} className="primary-button" type="button" disabled={pending || dirty || conflict || working.revision === 0 || samePublished} onClick={() => void publish()}>{w.commands.publish.isPending ? "게시 중" : "게시"}</button></div></div>}
    {error && <div className={styles.error} role="alert"><p>{error}</p>{conflict && <button className="ghost-button" type="button" onClick={() => confirmDiscard(() => { setLocalDraft(null); setConflict(false); setError(""); w.draftQuery.retry(); })}>작성 내용 버리고 최신 초안 확인</button>}</div>}
    <AsyncStateNotice error={query.error} isLoading={query.isLoading && !board} isPending={false} onRetry={retry} />
    {!board && !query.isLoading && !query.error && <p className={styles.empty}>아직 게시된 커리큘럼이 없습니다. 선생님이 게시하면 이곳에서 확인할 수 있습니다.</p>}
    {board && view === "placements" && w.canPlace && <CurriculumPlacementPanel focus={studentId ? { studentId, studentName: directory.selected?.id === studentId ? directory.selected.name : directory.items.find(s => s.id === studentId)?.name ?? null, onDone: () => { const next = new URLSearchParams(params); next.delete("student"); setParams(next, { replace: true }); } } : null} stageNames={stageNames} onLoadSummary={w.loadPlacementSummary} board={w.publishedQuery.data!} directory={directory} onLoad={w.loadPlacement} onSave={w.commands.batch.execute} onOpen={setInspected} onLoadAssessments={w.loadAssessments} />}
    {board && view !== "placements" && <>
      {!draftMode && w.placementQuery.error && <AsyncStateNotice error={new Error("내 학습 위치를 불러오지 못했습니다. 전체 과정은 볼 수 있습니다.")} isLoading={false} isPending={false} onRetry={w.placementQuery.retry} />}
      {!draftMode && w.placementQuery.isLoading && <p role="status">내 학습 위치를 확인하는 중입니다.</p>}
      {!draftMode && w.placementQuery.data && !w.placementQuery.data.currentNodeId && <p>아직 배정된 커리큘럼 위치가 없습니다. 기존 학습 이력은 유지됩니다.</p>}
      <form id="curriculum-draft" className={styles.workspace} data-editing={editing} onSubmit={event => { event.preventDefault(); void save(); }}>
        <div className={styles.boardSurface}><CurriculumBoard board={board} placement={draftMode ? null : w.placementQuery.data} onOpen={open} /></div>
        {editing && working && <CurriculumEditor key={nodeId} draft={working} nodeId={nodeId} pending={pending} courses={courses} contests={w.contestsQuery.data ?? []} optionsError={!!coursesError || !!w.contestsQuery.error} onChange={setLocalDraft} onPreview={() => setPreview(true)} onClose={close} />}
      </form>
      {nodeId && (!editing || preview) && <CurriculumDetail conditionEditor={draftMode && !preview ? <LevelUpConditionEditor board={board} nodeId={nodeId} workspace={w} /> : undefined} key={`${nodeId}:${preview}`} board={board} nodeId={nodeId} timetable={w.timetableQuery.data ?? []} timetableLoading={w.timetableQuery.isLoading} contestsLoading={draftMode && w.contestsQuery.isLoading} contestsError={draftMode ? w.contestsQuery.error : undefined} timetableError={w.timetableQuery.error} timetableNotice={draftMode ? "현재 게시본의 시간표입니다. 연결을 바꾼 초안을 게시하면 반영됩니다." : undefined} linkedContests={linkedContests} initialSection={params.get("section") === "timetable" ? "timetable" : params.get("section") === "contests" ? "contests" : "content"} onClose={preview ? () => setPreview(false) : close} onEdit={draftMode && !preview ? edit : undefined} />}
    </>}
    {draftMode && <details className={styles.history}><summary>저장·게시 이력</summary><AsyncStateNotice error={w.historyQuery.error} isLoading={w.historyQuery.isLoading} isPending={false} onRetry={w.historyQuery.retry} /><ul>{w.historyQuery.data?.map(a => <li key={a.id}>{a.action === "PUBLISHED" ? "게시" : "초안 저장"} {a.revision} · {new Date(a.changedAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}</li>)}</ul>{w.historyQuery.data?.length === 0 && <p>저장·게시 이력이 없습니다.</p>}</details>}
    {legacy && <details className={styles.history}><summary>기존 학습 이력</summary>{legacy}</details>}
    {inspected && <Modal title="학생 위치·이력" onClose={() => setInspected(null)}><p>현재 {w.publishedQuery.data?.content.courses.find(c => c.id === inspected.currentNodeId)?.title ?? "미배치"}</p>{inspected.legacyCurrentStageId && <p>기존 학습 단계와 이력을 유지하고 있습니다.</p>}<ul>{inspected.history.map(h => <li key={h.revision}>{new Date(h.changedAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })} · {w.publishedQuery.data?.content.courses.find(c => c.id === h.previous.currentNodeId)?.title ?? "미배치"} → {w.publishedQuery.data?.content.courses.find(c => c.id === h.current.currentNodeId)?.title ?? "미배치"}</li>)}</ul>{inspected.history.length === 0 && <p>새 보드의 배치 변경 이력이 없습니다.</p>}</Modal>}
  </section>;
}
