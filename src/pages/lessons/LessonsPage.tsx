import { LessonLibraryTools } from "./LessonLibraryTools";
import { BookOpenText, ChevronLeft, Plus } from "lucide-react";
import { CourseLessonManager } from "../../features/lessons/CourseLessonManager";
import { LessonLibraryContent } from "./LessonLibraryContent";
import { LearningSites, matchingSites } from "./LearningSites";
import { LessonLibraryIndex } from "./LessonLibraryIndex";
import type { LessonLibraryAccess } from "../../entities/lesson/library-summary";
import type { RoadmapGroup } from "../../entities/models";
import type { LoadProgressSummary } from "../../entities/lesson/progress-summary";
import type { LoadMyLearning } from "../../entities/lesson/my-learning";
import { UnavailableLesson, type LessonLibraryLoadState } from "./LessonLibraryNotices";
import { lessonPageNeighbors } from "../../entities/lesson/page-neighbors";
import { ClassroomCurriculum } from "../../features/lessons/ClassroomCurriculum";
import { useCurriculumEditor } from "./useCurriculumEditor";
import { useCollectionTab } from "./useCollectionTab";
import type { MoveLessonPage } from "../../entities/lesson/api/lesson-management-repository";
import { lazy, Suspense } from "react";
import { studioTabs, type StudioApi, type StudioTab } from "../../entities/lesson/classroom-studio";
import { ClassroomFrame, type ClassroomArea } from "../../features/lessons/ClassroomFrame";
import { ClassroomGuide } from "../../features/lessons/ClassroomGuide";
import { ClassroomHome } from "../../features/lessons/ClassroomHome";
import { ClassroomActivities } from "../../features/lessons/ClassroomActivities";
import type { SaveLessonDraft } from "../../entities/lesson/api/lesson-draft-repository";
import type { LessonDraftStore } from "../../entities/lesson/drafts";
import type { DeleteLessonChapterInput, DeleteLessonCollectionInput } from "../../entities/lesson/api/lesson-management-repository";
import { LessonMarkdownExport } from "../../features/lessons/LessonMarkdownExport";
import type { LessonAttachmentDownloader } from "../../entities/lesson/markdown-download";
import { ManagedClassroomHome } from "../../features/lessons/ManagedClassroomHome";
import { ClassroomObjectives, type LessonObjectiveAccess } from "../../features/lessons/ClassroomObjectives";
import { LessonMarkdownImport } from "../../features/lessons/LessonMarkdownImport";
import { useLessonProgressOverview } from "../../features/lessons/useLessonProgressOverview";
import { ClassroomPaneProvider, InitialExercise } from "../../features/lessons/ClassroomPanes";
import { ClassroomPager } from "../../features/lessons/ClassroomPager";
import { lessonTypeLabels, chapterKinds } from "../../entities/lesson/page-settings";
import { ClassroomNavigation } from "./ClassroomNavigation";
import book from "./ClassroomBook.module.css";
import { findLessonContinuation } from "../../entities/lesson/lesson-continuation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { Navigate, useLocation, useSearchParams } from "react-router-dom";
import type { Lesson, LessonAttachmentUpload, LessonCodeRunInput, LessonCodeRunResult, LessonCodeRuntimeQuery, LessonCodeSubmissionInput, LessonCodeSubmissionResult, LessonCollection, LessonProgress, LessonTutoringAccess, PageProps } from "../../entities/models";
import { LessonEditor } from "../../features/lessons/LessonEditor";
import { ExternalLessonModal, LessonChapterModal, LessonCollectionModal } from "../../features/lessons/LessonModals";
import { StudentLessonPreview } from "../../features/lessons/LessonPreviews";
import { ExternalLessonDetail, StudentExternalLessonView } from "../../features/lessons/ExternalLessonViews";
import type { LessonCourseLinkAccess } from "../../features/lessons/LessonCourseLinks";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { Modal } from "../../shared/ui/Modal";
import { IconButton } from "../../shared/ui/IconButton";
import styles from "./LessonsPage.module.css";

const ClassroomStudio = lazy(() => import("../../features/lessons/studio/ClassroomStudio"));

type LessonsPageProps = PageProps & {
  onMovePage: (input: MoveLessonPage) => Promise<void>;
  studioFor: (id: string) => StudioApi | null; canEditStudio: boolean;
  courseLinks?: LessonCourseLinkAccess;
  objectives?: LessonObjectiveAccess;
  /** 관리자·강사 교안 목록. 학생에게는 넘기지 않습니다. */
  library?: { access: LessonLibraryAccess; showMineFilter: boolean; tracks: RoadmapGroup[] };
  draftStore: LessonDraftStore;
  onLoadSavedLesson: (lessonId: string) => Promise<Lesson>;
  onSaveDraft: (input: SaveLessonDraft) => Promise<Lesson>;
  onDownloadAttachment: LessonAttachmentDownloader;
  collections: LessonCollection[];
  isPending: boolean;
  lessonRows: Lesson[];
  loadState: LessonLibraryLoadState;
  mode?: "staff" | "student";
  onAddChapter: (input: { lesson: Lesson; collectionId: string }) => Promise<Lesson>;
  onRunCode: (input: LessonCodeRunInput) => Promise<LessonCodeRunResult>;
  runtimeQuery: LessonCodeRuntimeQuery;
  onCompleteUnit: (input: { lessonId: string; unitId: string }) => Promise<LessonProgress>;
  onLoadProgressSummary: LoadProgressSummary;
  /** 학생 교안 목록의 이어서 학습과 교안별 진도(BE #423 5번). */
  onLoadMyLearning?: LoadMyLearning;
  onLoadProgress: (lessonId: string) => Promise<LessonProgress>;
  onSubmitCode: (input: LessonCodeSubmissionInput) => Promise<LessonCodeSubmissionResult>;
  tutoring?: LessonTutoringAccess;
  onExitStudentLesson?: () => void;
  onSetPublication: (input: { collectionId: string; published: boolean; allStudents?: boolean; version: number }) => Promise<LessonCollection>;
  onSaveCollection: (collection: LessonCollection) => Promise<LessonCollection>;
  onDeleteExternal: (lesson: Lesson) => Promise<void>;
  onDeleteChapter: (input: DeleteLessonChapterInput) => Promise<void>;
  onDeleteCollection: (input: DeleteLessonCollectionInput) => Promise<void>;
  onSaveLesson: (lesson: Lesson) => Promise<Lesson>;
  onUploadAttachment: (input: { file: File; onProgress?: (percent: number) => void; signal?: AbortSignal }) => Promise<LessonAttachmentUpload>;
};

const lessonsInCollection = (collection: LessonCollection, rows: Lesson[]) => collection.lessonIds
  .map((id) => rows.find((lesson) => lesson.id === id))
  .filter((lesson): lesson is Lesson => Boolean(lesson));

const narrowReader = () => window.matchMedia("(max-width: 900px)").matches;
const subscribeReaderWidth = (notify: () => void) => {
  const media = window.matchMedia("(max-width: 900px)");
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
};

export function LessonsPage({ courseLinks, objectives, library, onLoadProgressSummary, onLoadMyLearning, onMovePage, studioFor, canEditStudio: studioPermission, onLoadSavedLesson, draftStore, onSaveDraft, onDownloadAttachment, onDeleteExternal, onDeleteChapter, onDeleteCollection, collections, isPending, lessonRows, loadState, mode = "staff", onAddChapter, onCompleteUnit, onExitStudentLesson, onLoadProgress, onRunCode, onSetPublication, onSaveCollection, onSaveLesson, onSubmitCode, onUploadAttachment, onNotify, query, runtimeQuery, tutoring }: LessonsPageProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { tab, setTab } = useCollectionTab(!!objectives);
  const location = useLocation();
  const collectionId = searchParams.get("collection");
  const chapterId = searchParams.get("chapter");
  const classroomView = searchParams.get("view");
  const externalId = searchParams.get("external");
  const pageId = searchParams.get("page");
  const legacyLessonId = searchParams.get("lesson");
  const [chooseProgress, setChooseProgress] = useState(false);
  const [createCollectionOpen, setCreateCollectionOpen] = useState(false);
  const [createChapterOpen, setCreateChapterOpen] = useState(false);
  const [externalModal, setExternalModal] = useState<Lesson | "create" | null>(null);
  const isStudentMode = mode === "student";
  const canEditStudio = !isStudentMode && studioPermission;
  const [chapterAction, setChapterAction] = useState<{ chapter: string; kind: "add" | "settings"; key: number }>();
  const [editorHeader, setEditorHeader] = useState<HTMLDivElement | null>(null);
  const [editingCollection, setEditingCollection] = useState(searchParams.get("edit") === "classroom" ? collectionId : null);
  const editing = canEditStudio && Boolean(collectionId) && editingCollection === collectionId;
  const useDrawer = useSyncExternalStore(subscribeReaderWidth, narrowReader);
  const [tocOpen, setTocOpen] = useState(!isStudentMode && !narrowReader());

  useEffect(() => { if (useDrawer) setTocOpen(false); }, [useDrawer]);
  const visibleLessons = isStudentMode ? lessonRows.filter((lesson) => lesson.visibility === "학생 공개") : lessonRows;
  const visibleIds = useMemo(() => new Set(visibleLessons.map((lesson) => lesson.id)), [visibleLessons]);
  const standaloneExternal = useMemo(() => { const inCollections = new Set(collections.flatMap((collection) => collection.lessonIds)); return visibleLessons.filter((lesson) => lesson.kind === "external" && !inCollections.has(lesson.id)); }, [collections, visibleLessons]);
  const visibleCollections = isStudentMode ? collections.filter((collection) => collection.published !== false && collection.lessonIds.some((id) => visibleIds.has(id))) : collections;
  const legacyCollection = legacyLessonId ? visibleCollections.find((collection) => collection.lessonIds.includes(legacyLessonId)) : undefined;
  const selectedCollection = visibleCollections.find((collection) => collection.id === collectionId) ?? legacyCollection ?? null;
  const studio = useMemo(() => collectionId ? studioFor(collectionId) : null, [studioFor,collectionId]);
  const studioTab = studioTabs.find(tab => tab === classroomView);
  const chapters = selectedCollection ? lessonsInCollection(selectedCollection, visibleLessons) : [];
  const selectedChapter = chapters.find((lesson) => lesson.id === (chapterId ?? legacyLessonId)) ?? chapters[0] ?? null;
  const selectedExternal = visibleLessons.find((lesson) => lesson.id === (externalId ?? (!legacyCollection ? legacyLessonId : null)) && lesson.kind === "external") ?? null;
  const hasDetailLink = Boolean(collectionId || chapterId || legacyLessonId || externalId);
  const progressOverview = useLessonProgressOverview(selectedCollection ? chapters : lessonRows, isStudentMode && Boolean(selectedCollection), onLoadProgressSummary);
  const progressByChapter = progressOverview.data;

  const setLocation = ({ manage, exercise, ...input }: { exercise?: string; manage?: boolean; collection?: string; chapter?: string; page?: string; external?: string; view?: string; work?: string; template?: string; edit?: string; returnWork?: string; returnTemplate?: string; returnView?: string; student?: string }, replace = false) => {
    if (!input.chapter) setEditingCollection(null);
    const next = new URLSearchParams(searchParams);
    ["lesson", "collection", "chapter", "page", "external", "view", "tab", "student", "work", "template", "edit", "returnWork", "returnTemplate", "returnView"].forEach((key) => next.delete(key));
    if (input.chapter && !input.returnView && searchParams.has("returnView")) {
      for(const key of ["returnView","returnTemplate","returnWork"] as const) { const value=searchParams.get(key);if(value)next.set(key,value); }
    }
    Object.entries(input).forEach(([key, value]) => { if (value) next.set(key, value); });
    setSearchParams(next, { replace, state: exercise ? { exercise } : manage && input.collection ? { manageCollection: input.collection } : null });
  };

  useEffect(() => {
    if (!canEditStudio && selectedCollection && !chapterId && ["export","import","learning"].includes(classroomView ?? "")) {
      setSearchParams(new URLSearchParams({collection:selectedCollection.id}), {replace:true});
    }
  }, [canEditStudio, selectedCollection?.id, chapterId, classroomView, setSearchParams]);

  useEffect(() => {
    if (!legacyLessonId) return;
    if (legacyCollection) setLocation({ collection: legacyCollection.id, chapter: legacyLessonId }, true);
    else if (selectedExternal) setLocation({ external: selectedExternal.id }, true);
  // Canonicalize legacy links after their asynchronously loaded lesson becomes available.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [legacyCollection?.id, legacyLessonId, selectedExternal?.id]);

  useEffect(() => {
    if (!isStudentMode || !selectedCollection || classroomView !== "reader" || chapterId || legacyLessonId || progressOverview.loading || progressOverview.error) return;
    try {
      const next = findLessonContinuation(selectedCollection, visibleLessons, progressByChapter);
      if (next) setSearchParams(new URLSearchParams(next.search), { replace: true });
    } catch {
      onNotify("학습 위치를 확인하지 못했습니다. 진도를 다시 불러와 주세요.");
    }
  // Only automatic collection entry resumes; an explicit page remains a review link.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isStudentMode, selectedCollection?.id, classroomView, chapterId, legacyLessonId, progressOverview.loading, progressOverview.error, progressByChapter]);

  const editor = useCurriculumEditor({ chapters, collection: selectedCollection,
    current: { chapterId: selectedChapter?.id ?? "", pageId: pageId ?? undefined }, onMovePage, onSaveCollection, onNotify,
    onGo: item => setLocation({ collection: selectedCollection?.id, chapter: item.chapterId, page: item.pageId }),
  });
  const chapterModal = canEditStudio && selectedCollection && createChapterOpen && <LessonChapterModal collection={selectedCollection} isPending={isPending} onClose={() => setCreateChapterOpen(false)} onSave={async (lesson) => {
    const saved = await onAddChapter({ lesson, collectionId: selectedCollection.id });
    setCreateChapterOpen(false); setLocation({ collection: selectedCollection.id, chapter: saved.id }); onNotify("챕터를 추가했습니다"); return saved;
  }} />;

  const openChapterPage = (chapter: Lesson, page?: string, exercise?: string) => {
    if (selectedCollection) setLocation({ collection: selectedCollection.id, chapter: chapter.id, exercise, page: page ?? chapter.units?.[0]?.id });
  };
  const openArea = (area: ClassroomArea) => {
    if (!selectedCollection) return;
    if (area === "reader") {
      if (isStudentMode) setLocation({ collection: selectedCollection.id, view: "reader" });
      else if (selectedChapter) openChapterPage(selectedChapter);
      return;
    }
    setLocation({ collection: selectedCollection.id, view: area === "classroom" ? undefined : area });
  };
  const classroom = (area: ClassroomArea, content: React.ReactNode) => <ClassroomFrame student={isStudentMode} studio={studio} canEdit={canEditStudio} area={area} onArea={destination => {
    if (area === "classroom" && destination === "classroom") { if (tab === "objectives") setTab(); return; }
    if (area === "reader" && destination === "reader") setTocOpen(open => !open);
    else openArea(destination);
  }} onLibrary={() => setLocation({})}>{content}</ClassroomFrame>;
  if (selectedCollection && studioTab && studio) return classroom(studioTab, <Suspense fallback={<p role="status">강의실을 불러오는 중…</p>}><ClassroomStudio key={selectedCollection.id} api={studio} tab={studioTab} staff={canEditStudio} chapters={chapters} workId={searchParams.get("work")} templateKey={searchParams.get("template")} edit={searchParams.get("edit")==="1"} go={dest=>setLocation({collection:selectedCollection.id,...dest})} onUnit={id=>{
    const chapter=chapters.find(c=>c.id===id) ?? chapters.find(c=>c.units?.some(u=>u.id===id));
    if(chapter)setLocation({collection:selectedCollection.id,chapter:chapter.id,page:chapter.id===id?chapter.units?.[0]?.id:id,returnView:studioTab,returnTemplate:searchParams.get("template")??undefined,returnWork:searchParams.get("work")??undefined});
  }}/></Suspense>);
  if (selectedCollection && !chapterId && !legacyLessonId && (!classroomView || classroomView === "classroom" || classroomView === "manage" || (canEditStudio && classroomView === "learning"))) {
    const id = selectedCollection.id;
    const canManage = canEditStudio;
    if (classroomView) {
      const canonical = new URLSearchParams(searchParams);
      canonical.delete("view");
      if (classroomView === "learning") canonical.set("tab", "learning");
      return <Navigate replace to={{ pathname: location.pathname, search: canonical.toString(), hash: location.hash }}
        state={canManage && classroomView === "manage" ? { manageCollection: id } : null}/>;
    }
    const home = { collection: selectedCollection, chapters, student: isStudentMode, progress: progressByChapter,
      onOpen: openChapterPage, onResume: () => openArea("reader"), onLibrary: () => setLocation({}), onMyClasses: onExitStudentLesson };
    if (canManage) return <><ManagedClassroomHome key={id} {...home} courseLinks={courseLinks} objectives={objectives} tab={tab}
          onTab={setTab}
          onOpenLearningPage={(chapter, page, student) => setLocation({ collection: id, chapter, page, student })}
          isPending={isPending} onAddChapter={() => setCreateChapterOpen(true)}
          onExport={() => setLocation({ collection: id, view: "export" })} onImport={() => setLocation({ collection: id, view: "import" })}
          onSetPublication={onSetPublication} onSaveCollection={onSaveCollection} onSaveLesson={onSaveLesson}
          onDeleteChapter={onDeleteChapter} onDeleteCollection={onDeleteCollection} onNotify={onNotify}/>{chapterModal}</>;
    const read = isStudentMode ? undefined : objectives;
    if (read && tab === "objectives") return classroom("classroom", <ClassroomObjectives key={id} access={read} collection={selectedCollection} chapters={chapters} onNotify={onNotify}/>);
    return classroom("classroom", <ClassroomHome key={id} {...home} onObjectives={read && (() => setTab("objectives"))}/>);
  }
  if (selectedCollection && classroomView === "activities") return classroom("activities", <ClassroomActivities chapters={chapters} onOpen={openChapterPage} />);

  if (canEditStudio && selectedCollection && searchParams.get("view") === "export") return <LessonMarkdownExport studio={canEditStudio ? studio : null} key={selectedCollection.id} collection={selectedCollection} chapters={chapters} onDownloadAttachment={onDownloadAttachment} onClose={() => setLocation({ collection: selectedCollection.id, manage: true })} />;
  if (canEditStudio && selectedCollection && searchParams.get("view") === "import") return <LessonMarkdownImport collectionId={selectedCollection.id} onAddChapter={onAddChapter} onClose={() => setLocation({ collection: selectedCollection.id, manage: true })} />;

  const externalEditor = canEditStudio && externalModal && <ExternalLessonModal isPending={isPending}
      lesson={externalModal === "create" ? undefined : externalModal}
      onClose={() => setExternalModal(null)}
      onDelete={async lesson => {
        await onDeleteExternal(lesson);
        if (selectedExternal) setLocation({}, true);
        setExternalModal(null);
        onNotify("외부 교안을 삭제했습니다");
      }}
      onSave={async lesson => {
        await onSaveLesson(lesson);
        setExternalModal(null);
        onNotify(externalModal === "create" ? "외부 교안을 등록했습니다" : "외부 교안을 수정했습니다");
      }} />;
  if (selectedExternal) {
    return <section className="single-page-detail">
      {externalEditor}
      {isStudentMode && <IconButton plain label="교안 목록" onClick={() => setLocation({}, true)}><ChevronLeft aria-hidden="true" size={18} /></IconButton>}
      {isStudentMode ? <StudentExternalLessonView lesson={selectedExternal} onNotify={onNotify} /> : <ExternalLessonDetail lesson={selectedExternal} onEdit={canEditStudio && standaloneExternal.includes(selectedExternal) ? () => setExternalModal(selectedExternal) : undefined} onBack={() => setLocation({}, true)} onNotify={onNotify} />}
    </section>;
  }

  if (selectedCollection) {
    if (isStudentMode && !chapterId && !legacyLessonId && chapters.some((chapter) => (chapter.units?.length ?? 0) > 0)) return <section className="section-panel" aria-live="polite"><h2>{selectedCollection.title}</h2><p>{progressOverview.error || "이어서 학습할 위치를 확인하고 있습니다."}</p>{progressOverview.error && <button className="ghost-button" onClick={progressOverview.retry} type="button">진도 다시 불러오기</button>}</section>;
    const selectedUnits = selectedChapter?.units ?? [];
    const activeUnitId = isStudentMode ? (selectedUnits.some((unit) => unit.id === pageId) ? pageId : null) : pageId ?? selectedUnits[0]?.id ?? null;
    const selectUnit = (chapter: Lesson, unitId: string, replace = false) => setLocation({ collection: selectedCollection.id, chapter: chapter.id, page: unitId }, replace);
    const { previous, next, before, after } = lessonPageNeighbors(chapters, selectedChapter?.id, activeUnitId);
    const goToChapter = (chapter: Lesson, page?: string) => void editor.perform(async () => openChapterPage(chapter, page));
    const currentUnit = selectedUnits.find(unit => unit.id === activeUnitId) ?? selectedUnits[0];
    const chapterKind = selectedChapter?.tags.find(tag => chapterKinds.includes(tag));
    const toc = <ClassroomCurriculum title={selectedCollection.title} editing={editing} progress={isStudentMode ? progressByChapter : {}} chapters={chapters} current={{ chapterId: selectedChapter?.id ?? "", pageId: activeUnitId ?? undefined }} busy={editor.busy || isPending} error={editor.error} onMove={editor.move} onChapterAction={(chapter, kind) => void editor.perform(async () => {
          if (chapter !== selectedChapter?.id) setLocation({ collection:selectedCollection.id, chapter, page:chapters.find(item => item.id === chapter)?.units?.[0]?.id });
          setChapterAction({chapter,kind,key:Date.now()}); if (useDrawer) setTocOpen(false);
        })} onGo={item => {
          const go = () => { setLocation({ collection: selectedCollection.id, chapter: item.chapterId, page: item.pageId }); if (useDrawer) setTocOpen(false); };
          if (editing) void editor.perform(async () => go()); else go();
        }} onAddChapter={() => void editor.perform(async () => setCreateChapterOpen(true))} />;
    return classroom("reader", <section className={book.reader} data-classroom-book data-student={isStudentMode} data-authoring={editing}>
      <header className={book.header} data-testid="lesson-book-header">
        <ClassroomNavigation tocOpen={tocOpen} onToggle={() => setTocOpen(open => !open)}
          onBack={isStudentMode ? undefined : () => setLocation({ collection: selectedCollection.id })} />
        <nav className={book.path} aria-label="현재 학습 위치" title={selectedCollection.title}>
          {chapterKind && <small>{chapterKind}</small>}{currentUnit ? <span>{selectedChapter?.title ?? selectedCollection.title}</span> : <h1>{selectedChapter?.title ?? selectedCollection.title}</h1>}
          {currentUnit && <><span aria-hidden="true">›</span><h1 aria-current="page">{currentUnit.settings && <em>{lessonTypeLabels[currentUnit.settings.lessonType]}</em>}{currentUnit.title}</h1></>}
        </nav>
        <div className={book.actions} ref={setEditorHeader}>
          {!editing && studio && activeUnitId && <ClassroomGuide key={activeUnitId} api={studio} unit={activeUnitId} editable={canEditStudio}/>}
          {studioTabs.includes(searchParams.get("returnView") as StudioTab) && <button className="ghost-button" type="button" onClick={()=>setLocation({collection:selectedCollection.id,view:searchParams.get("returnView")??"projects",template:searchParams.get("returnTemplate")??undefined,work:searchParams.get("returnWork")??undefined})}>프로젝트로 돌아가기</button>}
        </div>
      </header>
      {editing && editor.error && <p role="alert" className={styles.moveError}>{editor.error}</p>}
      <InitialExercise.Provider value={location.state?.exercise}><ClassroomPaneProvider><div className={book.body} data-toc-open={tocOpen && !useDrawer}>
        {tocOpen && (useDrawer ? <Modal placement="drawer" title="교안 목차" onClose={() => setTocOpen(false)}>{toc}</Modal> : toc)}
        <div className={book.studyArea}>
        <div className={book.chapter}>
          {selectedChapter ? <>
            {selectedChapter.kind === "external" ? (isStudentMode ? <StudentExternalLessonView lesson={selectedChapter} onNotify={onNotify} /> : <ExternalLessonDetail lesson={selectedChapter} onBack={() => setLocation({ collection: selectedCollection.id })} onNotify={onNotify} />) : isStudentMode
              ? <StudentLessonPreview activeUnitId={activeUnitId} key={selectedChapter.id} lesson={selectedChapter} onActiveUnitChange={(unitId, replace) => selectUnit(selectedChapter, unitId, replace)} onCompleteUnit={onCompleteUnit} onLoadProgress={onLoadProgress} onProgressChange={progressOverview.update} onRunCode={onRunCode} onSubmitCode={onSubmitCode} runtimeQuery={runtimeQuery} tutoring={tutoring} />
              : <LessonEditor previousChapter={before && (() => goToChapter(before, before.units?.[before.units.length - 1]?.id))} nextChapter={after && { title: after.title, go: () => goToChapter(after) }} moving={editor.busy} chapterAction={chapterAction?.chapter === selectedChapter.id ? chapterAction : undefined} onChapterActionDone={() => setChapterAction(undefined)} headerHost={editorHeader} editing={editing} canEdit={canEditStudio} saveBeforeLeaving={editor.saveBeforeLeaving}
                onChangeEditing={next => {
                  setEditingCollection(next ? selectedCollection.id : null);
                  setLocation({ collection: selectedCollection.id, chapter: selectedChapter.id, page: activeUnitId ?? undefined }, true);
                }} onLoadSavedLesson={onLoadSavedLesson} draftStore={draftStore} onSaveDraft={onSaveDraft} activeUnitId={activeUnitId} isPending={isPending || editor.busy} key={selectedChapter.id + ":" + editor.revision} lesson={selectedChapter} onActiveUnitChange={(unitId, replace) => selectUnit(selectedChapter, unitId, replace)} onNotify={onNotify} onRunCode={onRunCode} onUploadAttachment={onUploadAttachment} runtimeQuery={runtimeQuery} tutoring={tutoring} />}
          </> : <div className={styles.blankBook}><BookOpenText size={28} /><strong>{canEditStudio ? "첫 챕터를 추가해 교안을 시작하세요." : "아직 등록된 챕터가 없습니다."}</strong>{canEditStudio && <button className="primary-button" onClick={() => setCreateChapterOpen(true)} type="button">첫 챕터 추가</button>}</div>}
        </div>
        </div>
      </div>
      </ClassroomPaneProvider></InitialExercise.Provider>
      {currentUnit && !editing && <ClassroomPager readingPending={isStudentMode && progressOverview.readingPending(selectedChapter?.id, currentUnit.id)} editing={editing} index={selectedUnits.indexOf(currentUnit) + 1} total={selectedUnits.length}
        previous={previous && (() => openChapterPage(previous.chapter, previous.pageId))} next={next && (() => openChapterPage(next.chapter, next.pageId))}
        nextChapter={next?.chapter.id !== selectedChapter?.id ? next?.chapter.title : undefined} />}
      {chapterModal}
    </section>);
  }

  if (!isStudentMode && classroomView === "links" && courseLinks) return <CourseLessonManager access={courseLinks} tracks={library?.tracks ?? []} onPublish={canEditStudio ? async (id) => {
    const target = collections.find((collection) => collection.id === id);
    if (target?.version === undefined) throw new Error("교안 정보를 불러오지 못했습니다. 새로고침한 뒤 다시 시도해 주세요.");
    await onSetPublication({ collectionId: id, published: true, version: target.version });
  } : undefined} />;

  if (hasDetailLink) return <UnavailableLesson loadState={loadState} onBack={() => setLocation({}, true)} />;
  return <section className={styles.workspace} data-testid="lesson-library">
    {!isStudentMode && <LessonLibraryTools
      lessons={standaloneExternal} query={searchParams.get("q") ?? query} onEdit={canEditStudio ? setExternalModal : undefined}
      onLinks={courseLinks ? () => setLocation({ view: "links" }) : undefined}
      onProgress={collections.length ? () => collections.length === 1 ? setLocation({ collection: collections[0].id, view: "learning" }) : setChooseProgress(true) : undefined}
      onRegister={() => setExternalModal("create")} onCreate={() => setCreateCollectionOpen(true)} />}
    {isStudentMode && progressOverview.error && <div role="alert"><span>{progressOverview.error}</span><button className="ghost-button" onClick={progressOverview.retry} type="button">진도 다시 불러오기</button></div>}
    <AsyncStateNotice error={loadState.error} isLoading={loadState.isLoading} isPending={false} onRetry={loadState.retry} />
    {!isStudentMode && library
      ? <LessonLibraryIndex access={library.access} courses={courseLinks?.courses ?? []} showMineFilter={library.showMineFilter} initialQuery={query} onOpen={setLocation} revision={collections} tracks={library.tracks} />
      : <LessonLibraryContent sites={<LearningSites staff={false} lessons={standaloneExternal} query={query} />} hasSites={matchingSites(standaloneExternal, query).length > 0} collections={collections} visibleCollections={visibleCollections} visibleLessons={visibleLessons} query={query} loadState={loadState} onLoadMyLearning={onLoadMyLearning} setLocation={setLocation} />}
    {canEditStudio && chooseProgress && <Modal title="학습 현황을 볼 교안 선택" onClose={() => setChooseProgress(false)}>
      <div className={styles.progressChoices}>{collections.map(item => <button className="ghost-button" type="button" key={item.id} onClick={() => {
        setChooseProgress(false);
        setLocation({ collection: item.id, view: "learning" });
      }}>{item.title}</button>)}</div>
    </Modal>}
    {canEditStudio && createCollectionOpen && <LessonCollectionModal isPending={isPending} onClose={() => setCreateCollectionOpen(false)} onSave={async (collection) => { const saved = await onSaveCollection(collection); setCreateCollectionOpen(false); setLocation({ collection: saved.id }); onNotify("교안을 만들었습니다"); return saved; }} />}
    {externalEditor}
  </section>;
}
