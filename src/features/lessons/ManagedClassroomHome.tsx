import { ArrowLeft, Download, Upload } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { useContext } from "react";
import { DeletionContext } from "../../entities/deletion/model/deletion-context";
import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import type { Lesson, LessonCollection } from "../../entities/models";
import type { DeleteLessonChapterInput, DeleteLessonCollectionInput } from "../../entities/lesson/api/lesson-management-repository";
import { isApiError } from "../../shared/api/api-error";
import { useCommandFeedback } from "../../shared/lib/command-feedback";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import { ToastNotice, useToastNotice } from "../../shared/ui/ToastNotice";
import { type ClassroomHomeProps } from "./ClassroomHome";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import styles from "./LessonCollectionManagement.module.css";
import { ManagedChapterList } from "./ManagedChapterList";
import { LessonLearningOverview } from "./LessonLearningOverview";
import { LessonLearningEmpty } from "./LessonLearningEmpty";
import { collectionLinkSummary, useCollectionLinks } from "./useCollectionLinks";
import { useChapterLearningStats } from "./useChapterLearningStats";
import shell from "./LessonManagementShell.module.css";
import { LessonCourseLinks, type LessonCourseLinkAccess } from "./LessonCourseLinks";
import { LessonObjectives } from "./LessonObjectives";
import type { LessonObjectiveAccess } from "./lesson-objective-draft";

export type ManagedCollectionTab = "contents" | "settings" | "objectives" | "learning";

type Props = ClassroomHomeProps & {
  tab: ManagedCollectionTab; onTab: (tab: ManagedCollectionTab) => void;
  onOpenLearningPage: (chapter: string, page: string, student: string) => void; isPending: boolean; onAddChapter: () => void;
  onExport: () => void; onImport: () => void; onNotify: (message: string) => void;
  onSetPublication: (input: { collectionId: string; published: boolean; allStudents?: boolean; version: number }) => Promise<LessonCollection>;
  onSaveCollection: (collection: LessonCollection) => Promise<LessonCollection>;
  onDeleteChapter: (input: DeleteLessonChapterInput) => Promise<void>;
  onDeleteCollection: (input: DeleteLessonCollectionInput) => Promise<void>;
  onSaveLesson: (lesson: Lesson) => Promise<Lesson>;
  courseLinks?: LessonCourseLinkAccess;
  /** 교안 평가지표. 학생 세션에는 없습니다. */
  objectives?: LessonObjectiveAccess;
};
export function ManagedClassroomHome({ tab, onTab, onOpenLearningPage, isPending, onAddChapter, onExport, onImport, onNotify, onSetPublication, onSaveCollection, onSaveLesson, onDeleteChapter, onDeleteCollection, courseLinks, objectives, ...home }: Props) {
  const { collection, chapters } = home;
  const links = useCollectionLinks(collection.id, courseLinks);
  // 학습 현황에서 답안을 확인하고 돌아오면 목차 지표를 다시 받습니다.
  const learning = useChapterLearningStats(collection.id, tab === "learning" ? "learning" : "outline");
  const pendingReview = learning.stats?.pendingReviewCount ?? 0;
  const location = useLocation();
  const routeUrl = location.pathname + location.search + location.hash;
  const canDelete = useContext(DeletionContext)?.canEditLessons === true;
  const confirm = useConfirmation();
  const feedback = useCommandFeedback();
  const { notify, toast, dismiss } = useToastNotice(collection.id);
  const alive = useRef(true);
  // A lazy route can retain this screen after the browser URL has already changed.
  const isCurrent = () => alive.current && window.location.pathname + window.location.search + window.location.hash === routeUrl;
  const chapterHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const [progress, setProgress] = useState("");
  const [objectivesDirty, setObjectivesDirty] = useState(false);
  const [deletingCollection, setDeletingCollection] = useState(false);
  const [draft, setDraft] = useState({ title: collection.title, summary: collection.summary });
  const [saved, setSaved] = useState(draft);
  useEffect(() => { setDraft(saved); }, [tab, saved]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const dirty = draft.title !== saved.title || draft.summary !== saved.summary;
  useUnsavedChanges(dirty && !deletingCollection, (from, to) => from.pathname !== to.pathname || from.search !== to.search);
  const busy = isPending || saving;
  const showError = (cause: unknown, fallback: string) => {
    feedback?.handled(cause); dismiss();
    if (isCurrent()) setError(cause instanceof Error ? cause.message : fallback);
  };
  const clearNotice = () => { setError(""); dismiss(); };
  const save = async () => {
    if (busy || !isCurrent() || !draft.title.trim()) return;
    setSaving(true); clearNotice();
    try {
      const result = await onSaveCollection({ ...collection, title: draft.title.trim(), summary: draft.summary.trim() });
      const next = { title: result.title, summary: result.summary };
      setSaved(next); setDraft(next); if (isCurrent()) notify("교안 설정을 저장했습니다.");
    } catch (cause) { showError(cause, "교안 설정을 저장하지 못했어요. 다시 시도해 주세요."); }
    finally { setSaving(false); }
  };
  const published = collection.published !== false;
  const hasChapters = collection.lessonIds.length > 0;
  const deletionBlocked = published && hasChapters;
  const readyCount = chapters.filter(chapter => chapter.visibility === "학생 공개").length;
  const openCount = chapters.filter(chapter => chapter.visibility === "학생 공개" && !chapter.stageIds?.length && !chapter.classIds?.length).length;
  const campusWide = published && collection.allStudents;
  const publish = async (nextPublished: boolean, allStudents = false) => {
    if (!canDelete || busy || !isCurrent() || collection.version === undefined) return;
    setSaving(true); clearNotice();
    try {
      const result = await onSetPublication({ collectionId: collection.id, published: nextPublished, allStudents, version: collection.version });
      if (allStudents && !result.allStudents) throw new Error("전체 학생 공개를 지원하지 않는 서버입니다.");
      if (isCurrent()) notify(allStudents ? "전체 학생에게 공개했습니다." : !nextPublished ? "교안을 비공개로 변경했습니다. 학습 기록은 유지됩니다." : "과정과 반의 공개 설정을 적용했습니다.");
    } catch (cause) { showError(cause, "공개 설정을 저장하지 못했어요. 다시 시도해 주세요."); }
    finally { setSaving(false); }
  };
  const setVisibility = async (targets: Lesson[], visibility: string) => {
    if (busy || !isCurrent() || !targets.length) return targets.map(chapter => chapter.id);
    setSaving(true); clearNotice();
    const failed: string[] = [];
    let lastError: unknown;
    for (const [index, chapter] of targets.entries()) {
      if (!isCurrent()) break;
      setProgress(`작성 상태 변경 중… ${index + 1}/${targets.length}`);
      try { if (chapter.visibility !== visibility) await onSaveLesson({ ...chapter, visibility }); }
      catch (cause) {
        feedback?.handled(cause); failed.push(chapter.id); lastError = cause;
        if (isApiError(cause) && (["network", "timeout", "unauthorized", "forbidden"].includes(cause.kind) || cause.status === 429 || (cause.status ?? 0) >= 500)) {
          failed.push(...targets.slice(index + 1).map(item => item.id)); break;
        }
      }
    }
    if (alive.current) { setSaving(false); setProgress(""); }
    if (isCurrent()) {
      if (failed.length) {
        const detail = lastError instanceof Error ? lastError.message : "잠시 후 다시 시도해 주세요.";
        setError(`${targets.length - failed.length}개 반영 · ${failed.length}개 미완료. ${detail} 미완료 챕터를 선택해 두었어요.`);
      } else notify(targets.length === 1 ? "챕터의 작성 상태를 변경했습니다." : `${targets.length}개 챕터의 작성 상태를 변경했습니다.`);
    }
    return failed;
  };
  const deleteChapter = async (chapter: Lesson) => {
    if (!canDelete || busy || !isCurrent() || collection.version === undefined || chapter.version === undefined) return;
    clearNotice();
    if (!await confirm({ title: "챕터를 삭제할까요?", description: `‘${chapter.title}’의 ${chapter.units?.length ?? 0}개 페이지와 첨부 자료를 더 이상 열 수 없습니다. 학생의 진도·답안·제출 기록은 보존됩니다. 삭제는 되돌릴 수 없습니다.`, confirmLabel: "챕터 삭제" }) || !isCurrent()) return;
    setSaving(true); clearNotice();
    try {
      await onDeleteChapter({ collectionId: collection.id, version: collection.version, lessonId: chapter.id, lessonVersion: chapter.version });
      if (isCurrent()) { notify("챕터를 삭제했습니다."); chapterHeading.current?.focus(); }
    } catch (cause) { showError(cause, "챕터를 삭제하지 못했어요. 다시 시도해 주세요."); }
    finally { if (alive.current) setSaving(false); }
  };
  const deleteCollection = async () => {
    if (!canDelete || busy || !isCurrent() || deletionBlocked || collection.version === undefined) return;
    clearNotice();
    const pagesKnown = chapters.length === collection.lessonIds.length && chapters.every(chapter => chapter.units !== undefined);
    const contents = hasChapters ? ` ${collection.lessonIds.length}개 챕터${pagesKnown ? `와 ${chapters.reduce((total, chapter) => total + (chapter.units?.length ?? 0), 0)}개 페이지` : "의 모든 페이지"}와 첨부 자료를 더 이상 열 수 없습니다. 학생의 학습 기록은 보존됩니다.` : "";
    if (!await confirm({ title: "교안을 삭제할까요?", description: `‘${collection.title}’ 교안을 삭제합니다.${contents} 되돌릴 수 없어요.${dirty ? " 저장하지 않은 제목과 설명도 사라집니다." : ""}`, confirmLabel: "교안 삭제" }) || !isCurrent()) return;
    setSaving(true); setDeletingCollection(true); setError("");
    try {
      await onDeleteCollection({ collectionId: collection.id, version: collection.version });
      if (isCurrent()) { home.onLibrary(); onNotify("교안을 삭제했습니다."); }
    }
    catch (cause) { showError(cause, "교안을 삭제하지 못했어요. 다시 시도해 주세요."); }
    finally { if (alive.current) { setSaving(false); setDeletingCollection(false); } }
  };
  const rename = async (chapter: Lesson, title: string) => {
    if (busy || !isCurrent() || !title) return false;
    setSaving(true); clearNotice();
    try { await onSaveLesson({ ...chapter, title }); if (isCurrent()) notify("챕터 제목을 변경했습니다."); return true; }
    catch (cause) { showError(cause, "챕터 제목을 저장하지 못했습니다."); return false; }
    finally { if (alive.current) setSaving(false); }
  };
  const move = async (chapter: Lesson, direction: -1 | 1) => {
    if (busy || !isCurrent()) return;
    const lessonIds = [...collection.lessonIds];
    const index = lessonIds.indexOf(chapter.id); const next = index + direction;
    if (index < 0 || next < 0 || next >= lessonIds.length) return;
    [lessonIds[index], lessonIds[next]] = [lessonIds[next], lessonIds[index]];
    setSaving(true); clearNotice();
    try { await onSaveCollection({ ...collection, lessonIds }); if (isCurrent()) notify("챕터 순서를 변경했습니다."); }
    catch (cause) { showError(cause, "챕터 순서를 저장하지 못했습니다."); }
    finally { if (alive.current) setSaving(false); }
  };
  const restricted = chapters.filter(chapter => chapter.visibility === "학생 공개" && (chapter.stageIds?.length || chapter.classIds?.length));
  const clearRestrictions = async (chapter: Lesson) => {
    if (busy || !isCurrent()) return;
    if (!await confirm({ title: "반·단계 제한을 해제할까요?", description: `‘${chapter.title}’의 기존 반과 단계 지정이 삭제됩니다. ${campusWide ? "이 캠퍼스의 모든 학생이 바로 볼 수 있습니다." : "교안의 공개 설정에 따라 볼 수 있는 학생이 달라집니다."}`, confirmLabel: "제한 해제" }) || !isCurrent()) return;
    setSaving(true); clearNotice();
    try {
      await onSaveLesson({ ...chapter, stageIds: [], classIds: [] });
      if (isCurrent()) notify("챕터의 반·단계 제한을 해제했습니다.");
    } catch (cause) { showError(cause, "제한을 해제하지 못했습니다."); }
    finally { if (alive.current) setSaving(false); }
  };
  const settings = <div className={shell.settings}>
    <form className={styles.settings} onSubmit={event => { event.preventDefault(); void save(); }}>
      <fieldset disabled={busy}>
        <label>교안 제목<input required maxLength={150} value={draft.title} onChange={event => setDraft(current => ({ ...current, title: event.target.value }))}/></label>
        <label>교안 설명<textarea rows={3} maxLength={1000} value={draft.summary} onChange={event => setDraft(current => ({ ...current, summary: event.target.value }))}/></label>
      </fieldset>
      <section className={styles.publication} aria-label="교안 공개 설정">
        <div><strong>{campusWide ? "전체 학생 공개 중" : published ? "과정·반별 공개" : "교안 비공개"}</strong>
          {openCount ? <p>{campusWide ? `수강 여부와 관계없이 챕터 ${openCount}개를 볼 수 있어요.` : `전체 학생에게 공개하면 수강하지 않은 학생도 챕터 ${openCount}개를 볼 수 있어요.`}</p>
            : <p>전체 학생에게 공개할 챕터가 없어요. 챕터를 학생 공개로 바꾸고 반·단계 제한을 해제해 주세요.</p>}
          {restricted.length > 0 && <details>
            <summary data-disclosure>반·단계 제한이 있는 챕터 {restricted.length}개</summary>
            {restricted.map(chapter => <div key={chapter.id}>{chapter.title} <button type="button" className="ghost-button" disabled={busy || chapter.version === undefined} onClick={() => void clearRestrictions(chapter)}>제한 해제</button></div>)}
          </details>}
        </div>
        <div className={styles.publicationActions}>
          {!campusWide && <button type="button" className="ghost-button" disabled={busy || !openCount} onClick={() => void publish(true, true)}>전체 학생 공개</button>}
          {(!published || campusWide) && <button type="button" className="ghost-button" disabled={busy || (!campusWide && !readyCount)} onClick={() => void publish(true)}>{campusWide ? "과정·반별 공개로 전환" : "과정·반별 공개하기"}</button>}
          {published && <button className="ghost-button" disabled={busy} onClick={() => void publish(false)} type="button">교안 비공개로 전환</button>}
        </div>
      </section>
      <LessonCourseLinks collection={collection} links={links}/>
      <div className={styles.settingsActions}><button className="ghost-button" disabled={busy || !dirty} onClick={() => setDraft(saved)} type="button">변경 취소</button><button className="primary-button" disabled={busy || !dirty || !draft.title.trim()} type="submit">{saving ? "저장 중…" : "설정 저장"}</button></div>
    </form>
  </div>;
  const footer = canDelete ? <footer className={styles.deleteCollection}>
      <div><strong>교안 삭제</strong><p id="collection-delete-hint">{deletionBlocked ? "교안을 비공개로 전환한 뒤 삭제할 수 있어요." : hasChapters ? "학생의 학습 기록은 보존됩니다. 삭제는 되돌릴 수 없습니다." : "챕터가 없는 교안입니다. 삭제하면 되돌릴 수 없어요."}</p></div>
      <button className={`ghost-button ${styles.danger}`} aria-describedby="collection-delete-hint" disabled={busy || deletionBlocked || collection.version === undefined} onClick={() => void deleteCollection()} type="button">교안 삭제</button>
    </footer> : null;
  return <section className={shell.shell} aria-label="교안 관리">
    <nav className={shell.breadcrumb} aria-label="이동 경로"><button className="back-button" type="button" onClick={home.onLibrary}><ArrowLeft size={16} aria-hidden="true" />교안</button><span aria-hidden="true">/</span><span>{collection.title}</span></nav>
    <header className={shell.header}><div><div className={shell.title}><h1>{collection.title}</h1><span className={shell.badge} data-ready={published}>{campusWide ? "전체 학생" : published ? "과정·반별" : "게시 전"}</span></div><p data-testid="collection-summary">{`${chapters.length}챕터 · ${chapters.reduce((count, chapter) => count + (chapter.units?.length ?? 0), 0)}쪽`}{!links.loading && !links.error && ` · ${campusWide ? "전체 학생 공개" : collectionLinkSummary(links.linked, published)}`}</p></div><button className="ghost-button" type="button" disabled={!chapters.some(chapter => chapter.units?.length)} onClick={home.onResume}>강의 열기</button></header>
    <nav className={shell.tabs} aria-label="교안 화면"><button type="button" aria-current={tab === "contents" ? "page" : undefined} onClick={() => onTab("contents")}>목차</button><button type="button" aria-current={tab === "settings" ? "page" : undefined} onClick={() => onTab("settings")}>교안 설정{dirty && " · 저장하지 않음"}</button>{objectives && <button type="button" aria-current={tab === "objectives" ? "page" : undefined} onClick={() => onTab("objectives")}>평가지표{objectivesDirty && " · 저장하지 않음"}</button>}<button type="button" aria-current={tab === "learning" ? "page" : undefined} onClick={() => onTab("learning")} aria-label={pendingReview ? `학습 현황, 검토 대기 ${pendingReview}개` : undefined}>학습 현황{pendingReview > 0 && <em className={shell.count}>검토 {pendingReview}</em>}</button></nav>
    <div hidden={tab !== "contents"}><ManagedChapterList chapters={chapters} busy={busy} stats={learning.stats} statsError={learning.error} onRetryStats={learning.retry} heading={chapterHeading} onAdd={onAddChapter} onOpen={home.onOpen} onDelete={canDelete ? deleteChapter : undefined} onRename={rename} onMove={move} onSetVisibility={setVisibility}/><div className={shell.transfers}><IconButton label="교안 다운로드" disabled={busy || !chapters.length} onClick={onExport} type="button"><Download aria-hidden="true" size={18} /></IconButton><button className="ghost-button" disabled={busy} onClick={onImport} type="button"><Upload size={16} aria-hidden="true"/>Markdown 가져오기</button></div></div>
    {tab === "settings" && <>{settings}{footer}</>}
    {tab === "objectives" && objectives && <LessonObjectives access={objectives} collectionId={collection.id} chapters={chapters} onDirtyChange={setObjectivesDirty}
      onNotify={message => { clearNotice(); notify(message); }} onError={message => { dismiss(); setError(message); }}/>}
    {tab === "learning" && <LessonLearningOverview objectives={objectives} lessons={chapters} collectionId={collection.id} classes={courseLinks?.classes ?? []} onOpenPage={onOpenLearningPage} emptyState={<LessonLearningEmpty collection={collection} access={courseLinks}/>}/>}
    {progress && <p className={styles.hint} role="status">{progress}</p>}
    {error ? <ToastNotice persistent message={error} onClose={() => setError("")}/> : toast}
  </section>;
}
