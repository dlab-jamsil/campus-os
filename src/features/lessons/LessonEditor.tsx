import { BookOpenText, Download, ExternalLink, FilePlus2, Link2, Paperclip, Trash2 } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { DeletionContext } from "../../entities/deletion/model/deletion-context";
import { ClassroomPanes } from "./ClassroomPanes";
import type { LessonEditorProps } from "./lesson-editor-props";
import { chapterKinds } from "../../entities/lesson/page-settings";
import controls from "./LessonEditorControls.module.css";
import { LessonPageSettingsFields } from "./LessonPageSettingsFields";
import { createPortal } from "react-dom";
import { usePageGuideEditor } from "./usePageGuideEditor";
import { ClassroomPager } from "./ClassroomPager";
import { LessonPageTools } from "./LessonPageTools";
import { Modal } from "../../shared/ui/Modal";
import reading from "./LessonPreviews.module.css";
import { LessonPrint } from "./LessonPrint";
import { LessonExerciseEditor } from "./LessonExerciseEditor";
import { isLessonExercise, lessonBodyMarkdown, parseLessonBodyMarkdown, replaceLessonBody } from "../../entities/lesson/exercises";
import type { LessonResource } from "../../entities/models";
import { useCommandFeedback } from "../../shared/lib/command-feedback";
import { useLessonAutosave, useLessonDraft } from "./useLessonDraft";
import { isQuestionImageResource, lessonBlockUploadIds, removeLessonUpload, retainQuestionResources, setQuestionImage } from "../../entities/lesson/question-images";
import type { QuestionImageTarget } from "./QuestionImageField";
import { isLessonPracticeCode } from "../../entities/lesson/code-purpose";
import { insertMarkdownMedia, markdownMediaPosition } from "../../entities/lesson/markdown-media";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import { isLessonMedia } from "../../entities/lesson/api/lesson-media-repository";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { useToastNotice } from "../../shared/ui/ToastNotice";
import { lazy, Suspense, useContext, useEffect, useRef, useState } from "react";
import type { Lesson, LessonUnit } from "../../entities/models";
import { getLessonUnits, lessonBlocksToMarkdown, lessonContentSchemaVersion } from "../../entities/lesson/lesson-content";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { LessonBlockEditor } from "./LessonBlockEditor";
import { LessonMarkdownEditor } from "./LessonMarkdownEditor";
import { LessonResourceModal } from "./LessonModals";
import { StudentLessonPreview } from "./LessonPreviews";
import styles from "./LessonEditor.module.css";
const LessonRichEditor = lazy(() => import("./LessonRichEditor").then(module => ({ default: module.LessonRichEditor })));
export function LessonEditor({ previousChapter, nextChapter, moving, chapterAction, onChapterActionDone, headerHost, editing, canEdit, saveBeforeLeaving, onChangeEditing, onLoadSavedLesson, draftStore, onSaveDraft, activeUnitId, isPending, lesson, onActiveUnitChange, onNotify, onRunCode, onUploadAttachment, runtimeQuery, tutoring }: LessonEditorProps) {
  const canDelete = useContext(DeletionContext)?.canEditLessons === true;
  const confirm = useConfirmation();
  const commandFeedback = useCommandFeedback();
  const draft = useLessonDraft({ lesson, store: draftStore, onSaveDraft, onLoadSavedLesson });
  const { units, setUnits, markdownDrafts, setMarkdownDrafts, lessonDraft, setLessonDraft, dirty, snapshot, saveError } = draft;
  useEffect(() => { commandFeedback?.clear(); }, [snapshot]);
  const [activityOnly, setActivityOnly] = useState(false);
  const [resourcesOpen, setResourcesOpen] = useState(false);
  const [chapterSettingsOpen, setChapterSettingsOpen] = useState(false);
  const [focusBlockId, setFocusBlockId] = useState<string | null>(null);
  const [printOpen, setPrintOpen] = useState(false);
  const studentView = !editing;
  const initialUnitIndex = activeUnitId ? units.findIndex((unit) => unit.id === activeUnitId) : -1;
  const [selectedUnitIndex, setSelectedUnitIndex] = useState(initialUnitIndex >= 0 ? initialUnitIndex : 0);
  const saveFeedback = useToastNotice(lesson.id);
  const errorDetailsRef = useRef<HTMLButtonElement>(null);
  const saveButtonRef = useRef<HTMLButtonElement>(null);
  const [restoreFocus, setRestoreFocus] = useState<"save" | "error" | null>(null);
  useEffect(() => {
    if (!restoreFocus || draft.restoring) return;
    const target = restoreFocus === "save" ? saveButtonRef : errorDetailsRef;
    target.current?.focus({ preventScroll: true });
    setRestoreFocus(null);
  }, [restoreFocus, draft.restoring]);
  const errorFeedback = useToastNotice(lesson.id, { label: "저장된 내용으로 되돌리기", onClick: () => void restoreSaved(), disabled: draft.saving || draft.restoring || isPending });
  const errorMessage = saveError ? `${saveError.message}\n작성 내용은 그대로 남아 있습니다.` : draft.recoveryError || "";
  useEffect(() => {
    if (saveError) commandFeedback?.handled(saveError);
    if (errorMessage) errorFeedback.notify(errorMessage, "alert");
    else errorFeedback.dismiss();
  }, [saveError, errorMessage, errorFeedback.notify, errorFeedback.dismiss, commandFeedback]);
  useEffect(() => { if (draft.recovered) errorFeedback.notify("이 브라우저에 남아 있던 작성 내용을 복구했습니다."); }, []);
  useEffect(() => { if (dirty || draft.saving || saveError) saveFeedback.dismiss(); }, [snapshot, dirty, draft.saving, saveError, saveFeedback.dismiss]);
  const [editMode, setEditMode] = useState<"document" | "blocks" | "markdown">("document");
  const mediaHistory = useRef(new Map<string, LessonResource>());
  units.forEach(unit => unit.resources.forEach(resource => { if (resource.uploadId) mediaHistory.current.set(`${unit.id}:${resource.uploadId}`, resource); }));
  const [mediaKind, setMediaKind] = useState<"image" | "video">("image");
  const richInsertion = useRef<((resource: LessonResource) => void) | null>(null);
  useUnsavedChanges(dirty && Boolean(draft.recoveryError), (current, next) => {
    const before = new URLSearchParams(current.search); const after = new URLSearchParams(next.search);
    return current.pathname !== next.pathname || before.get("chapter") !== after.get("chapter");
  });
  const [resourceModalOpen, setResourceModalOpen] = useState(false);
  const [questionImageTarget, setQuestionImageTarget] = useState<QuestionImageTarget | null>(null);
  const [mediaPosition, setMediaPosition] = useState<number | null>(null);
  const [mediaReplaceId, setMediaReplaceId] = useState<string | null>(null);
  const [markdownInsertion, setMarkdownInsertion] = useState<{ markdown: string; position: number; cursor: number } | null>(null);
  const [markdownCursor, setMarkdownCursor] = useState<{ position: number } | null>(null);
  const selectedUnit = units[selectedUnitIndex] ?? units[0];
  const guide = usePageGuideEditor(selectedUnit?.id);
  useLessonAutosave(draft, guide.busy);
  useEffect(() => {
    saveBeforeLeaving.current = async () => await guide.save() ? draft.prepareNavigation() : undefined;
    return () => { saveBeforeLeaving.current = null; };
  }, [saveBeforeLeaving, guide.save, draft.prepareNavigation]);
  // Keep temporary page IDs, assigned IDs and the reading view on the same page.
  useEffect(() => {
    if (selectedUnit?.id && selectedUnit.id !== activeUnitId) onActiveUnitChange?.(selectedUnit.id, true);
  }, [selectedUnit?.id]);
  const previewLesson: Lesson = { ...draft.base, ...lessonDraft, units, contentSchemaVersion: lessonContentSchemaVersion };
  useEffect(() => {
    if (!activeUnitId) return;
    const nextIndex = units.findIndex((unit) => unit.id === activeUnitId);
    if (nextIndex >= 0) setSelectedUnitIndex((current) => current === nextIndex ? current : nextIndex);
  }, [activeUnitId]);
  const updateSelectedUnit = (update: (unit: LessonUnit) => LessonUnit) => {
    setUnits((current) => current.map((unit, index) => index === selectedUnitIndex ? update(unit) : unit));
  };
  const updateMarkdown = (markdown: string) => {
    const parsed = parseLessonBodyMarkdown(markdown, `${lesson.id}-unit-${selectedUnit.id ?? selectedUnit.sequence}`, selectedUnit);
    const importedExercises = parsed.filter(isLessonExercise);
    const body = parsed.filter(block => !isLessonExercise(block));
    setMarkdownDrafts(current => current.map((draft, index) => index === selectedUnitIndex ? importedExercises.length ? lessonBlocksToMarkdown(body) : markdown : draft));
    updateSelectedUnit(unit => replaceLessonBody(unit, parsed));
    if (importedExercises.length) setFocusBlockId(importedExercises[0].id);
  };
  useEffect(() => {
    setResourcesOpen(false); setFocusBlockId(null); richInsertion.current = null; setResourceModalOpen(false); setMediaPosition(null); setMediaReplaceId(null); setQuestionImageTarget(null); setMarkdownInsertion(null); setMarkdownCursor(null);
  }, [selectedUnitIndex, draft.resetCount]);
  const selectUnit = async (index: number) => {
    if (guide.dirty && !await guide.save()) return;
    setSelectedUnitIndex(index);
    const unitId = units[index]?.id;
    // A previous navigation can still be pending when this selection returns to activeUnitId.
    if (unitId) onActiveUnitChange?.(unitId);
  };
  const addUnit = async () => {
    if (guide.dirty && !await guide.save()) return;
    if (units.length >= 100) { onNotify("챕터에는 100페이지까지 추가할 수 있습니다."); return; }
    const index = units.length;
    const unit: LessonUnit = { settings:{subtitle:"",lessonType:"book",graded:true}, id: `draft-${crypto.randomUUID()}`, sequence: index + 1, title: `새 페이지 ${index + 1}`, contentSchemaVersion: lessonContentSchemaVersion, blocks: [], resources: [] };
    setUnits((current) => [...current, unit]);
    setMarkdownDrafts((current) => [...current, ""]);
    setSelectedUnitIndex(index);
    if (unit.id) onActiveUnitChange?.(unit.id);
    setEditMode("document");
  };
  const lastAction = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!editing || !chapterAction || lastAction.current === chapterAction.key) return;
    lastAction.current = chapterAction.key;
    if (chapterAction.kind === "add") addUnit();
    else setChapterSettingsOpen(true);
    onChapterActionDone();
  }, [chapterAction, editing]);
  const deleteSelectedUnit = async () => {
    if (!canDelete) return;
    if (guide.dirty && !await guide.save()) return;
    if (!selectedUnit) return;
    if (units.length === 1) { onNotify("챕터에는 페이지가 하나 이상 필요합니다."); return; }
    if (!(await confirm({ title: "페이지를 삭제할까요?", description: `「${selectedUnit.title}」 페이지와 문항·자료가 삭제되며 되돌릴 수 없습니다. 학습 기록이 있으면 삭제를 저장할 수 없습니다.`, confirmLabel: "페이지 삭제" }))) return;
    const nextUnits = units.filter((_, index) => index !== selectedUnitIndex).map((unit, index) => ({ ...unit, sequence: index + 1 }));
    setUnits(nextUnits);
    setMarkdownDrafts((current) => current.filter((_, index) => index !== selectedUnitIndex));
    setSelectedUnitIndex(Math.min(selectedUnitIndex, nextUnits.length - 1));
    setEditMode("document");
  };
  async function restoreSaved() {
    errorFeedback.dismiss();
    const saved = await draft.restoreSaved(() => confirm({
      title: "저장된 내용으로 되돌릴까요?",
      description: `「${lessonDraft.title || "제목 없는 챕터"}」의 모든 페이지에서 저장하지 않은 본문, 문제, 설정을 삭제하고 서버에 마지막으로 저장된 내용을 불러옵니다. 삭제한 변경사항은 되살릴 수 없습니다.`,
      confirmLabel: "되돌리기",
    }));
    if (!saved) { setRestoreFocus("error"); return; }
    const restoredUnits = getLessonUnits(saved);
    const restoredIndex = restoredUnits.findIndex(unit => unit.id === selectedUnit?.id);
    setSelectedUnitIndex(restoredIndex >= 0 ? restoredIndex : Math.min(selectedUnitIndex, restoredUnits.length - 1));
    mediaHistory.current.clear(); commandFeedback?.clear();
    saveFeedback.notify("저장된 내용으로 되돌렸습니다.");
    setRestoreFocus("save");
  }

  const hasActivity = !["note","video"].includes(selectedUnit?.settings?.lessonType ?? "");
  useEffect(() => { if (!hasActivity) setActivityOnly(false); }, [hasActivity]);
  const saveBar = (
      <div className={styles.saveBar} inert={moving}>
        <div className={styles.saveContext}><div className={styles.saveStatus}>{draft.loadingSaved ? <span role="status">저장된 내용을 불러옵니다…</span> : errorMessage && !draft.saving ? <button ref={errorDetailsRef} className={styles.errorDetails} onClick={() => errorFeedback.notify(errorMessage, "alert")} type="button">저장 오류 확인</button> : <span role="status">{draft.saving ? "페이지를 저장하고 있습니다…" : dirty ? "변경 내용을 자동 저장합니다" : ""}</span>}</div></div>
        <div className={styles.saveActions}>
          {canEdit && <button className="ghost-button" aria-pressed={!studentView} onClick={async () => {
            if (studentView || await guide.save()) onChangeEditing(studentView);
          }} type="button">{studentView ? "챕터 편집" : "보기 화면"}</button>}
          <IconButton label="PDF 저장" onClick={() => setPrintOpen(true)} type="button"><Download aria-hidden="true" size={17} /></IconButton>
          {editing && <button ref={saveButtonRef} className="primary-button" disabled={draft.saving || guide.busy} onClick={async () => { if (await guide.save() && await draft.save(selectedUnit?.id)) saveFeedback.notify("챕터를 저장했습니다."); }} type="button">{draft.saving ? "저장 중…" : saveError ? "다시 저장" : "저장"}</button>}
        </div>
      </div>
  );
  return (
    <article className={`section-panel editor-panel ${styles.editor} ${controls.scope}`} data-view={studentView ? "read" : "edit"} inert={draft.restoring || moving} aria-busy={draft.restoring || moving}>
      {headerHost ? createPortal(saveBar, headerHost) : saveBar}

      {studentView ? <StudentLessonPreview activeUnitId={selectedUnit?.id} lesson={previewLesson} onActiveUnitChange={id => { const index = units.findIndex(unit => unit.id === id); if (index >= 0) selectUnit(index); }} onRunCode={onRunCode} runtimeQuery={runtimeQuery} tutoring={tutoring} /> : <>
      {selectedUnit ? <>
        {hasActivity && <div className={reading.paneSwitch} role="group" aria-label="편집 영역">
          <button type="button" aria-pressed={!activityOnly} onClick={() => setActivityOnly(false)}>교안</button>
          <button type="button" aria-pressed={activityOnly} onClick={() => setActivityOnly(true)}>실습</button>
        </div>}
        <ClassroomPanes className={styles.authoringWorkspace} split={hasActivity} activityOnly={hasActivity && activityOnly}>
          <section data-paper aria-label="본문과 자료 편집" className={styles.authoringPane}>
            <div aria-label="본문 스크롤 영역" role="region" tabIndex={0} key={`${selectedUnit.id}:${draft.resetCount}`} className={styles.bodyScroll}>
        <section className={styles.unitTitleCard}>
          <label><span className="sr-only">페이지 제목</span><input aria-label="페이지 제목" autoComplete="off" name="lesson-page-title" onChange={(event) => updateSelectedUnit((unit) => ({ ...unit, title: event.target.value }))} value={selectedUnit.title} /></label>
          {!resourcesOpen && <>
            <div aria-label="교안 편집 방식" className={styles.editModeTabs} role="tablist">
              <button aria-selected={editMode === "document"} onClick={() => setEditMode("document")} aria-label="문서 편집" role="tab" type="button">문서</button>
              <button aria-selected={editMode === "blocks"} onClick={() => setEditMode("blocks")} aria-label="일반 편집" role="tab" type="button">일반</button>
              <button aria-selected={editMode === "markdown"} onClick={() => { setMarkdownDrafts((current) => current.map((draft, index) => index === selectedUnitIndex ? lessonBodyMarkdown(selectedUnit) : draft)); setEditMode("markdown"); }} aria-label="Markdown 편집" role="tab" type="button">MD</button>
            </div>
          </>}
          <LessonPageTools last={units.length <= 1} onResources={() => setResourcesOpen(true)} onSettings={() => setChapterSettingsOpen(true)} onAdd={addUnit} onDelete={deleteSelectedUnit}/>
        <LessonPageSettingsFields unit={selectedUnit} onChange={settings => updateSelectedUnit(unit=>({...unit,settings}))}
          restoring={!draft.base.units?.some(unit => unit.id === selectedUnit.id) || (!draft.pageDirty(selectedUnit) && !guide.dirty) || draft.saving || guide.busy} onRestore={async () => {
            if (selectedUnit.id && await draft.restorePage(selectedUnit.id, () => confirm({title:"이 레슨을 되돌릴까요?",description:"이 페이지의 본문·유형·문법·성적 설정과 해설을 마지막 저장 상태로 되돌립니다.",confirmLabel:"되돌리기"}))) guide.discard();
          }}/>

        </section>
        <div hidden={resourcesOpen} aria-label="교안 본문" role="region">
            {editMode === "document" ? <Suspense fallback={<p role="status">편집기를 준비하고 있습니다…</p>}><LessonRichEditor key={selectedUnit.id} blocks={selectedUnit.blocks.filter(block => block.type !== "question" && !isLessonPracticeCode(block))} onInsertMedia={(insert, kind) => { setMediaKind(kind); richInsertion.current = insert; setMediaPosition(null); setResourceModalOpen(true); }} onChange={body => updateSelectedUnit(unit => {
                const exercises = unit.blocks.filter(block => block.type === "question" || isLessonPracticeCode(block));
                const blocks = [...body, ...exercises];
                const removed = unit.blocks.filter(block => block.type === "media" && !blocks.some(next => next.id === block.id)).flatMap(lessonBlockUploadIds);
                const used = new Set(blocks.flatMap(lessonBlockUploadIds));
                const resources = unit.resources.filter(resource => !resource.uploadId || !removed.includes(resource.uploadId) || used.has(resource.uploadId));
                for (const uploadId of used) {
                  const previous = mediaHistory.current.get(`${unit.id}:${uploadId}`);
                  if (previous && !resources.some(resource => resource.uploadId === uploadId)) resources.push({ ...previous, id: `restored-${crypto.randomUUID()}` });
                }
                return { ...unit, blocks, resources };
              })} /></Suspense> : editMode === "blocks"
              ? <LessonBlockEditor onMoveToPractice={id => { updateSelectedUnit(unit => ({ ...unit, blocks: [...unit.blocks.filter(block => block.id !== id), ...unit.blocks.filter(block => block.id === id && block.type === "code").map(block => ({ ...block, purpose: "practice" as const }))] })); setFocusBlockId(id); setActivityOnly(true); }} onInsertMedia={(index, replaceId) => { setMediaPosition(index); setMediaReplaceId(replaceId ?? null); setResourceModalOpen(true); }} blocks={selectedUnit.blocks.filter(block => !isLessonExercise(block))} lessonId={`${lesson.id}-unit-${selectedUnit.id ?? selectedUnit.sequence}`} onChange={body => updateSelectedUnit(unit => replaceLessonBody(unit, body))} />
              : <LessonMarkdownEditor onChange={updateMarkdown} onCursorRestored={() => setMarkdownCursor(null)} restoreCursor={resourceModalOpen || isPending ? null : markdownCursor} onInsertMedia={cursor => {
                const markdown = markdownDrafts[selectedUnitIndex] ?? "";
                try {
                  const position = markdownMediaPosition(markdown, cursor);
                  setMarkdownInsertion({ markdown, position, cursor }); setResourceModalOpen(true);
                } catch (cause) { onNotify(cause instanceof Error ? cause.message : "이미지와 영상을 넣을 위치를 확인해 주세요."); }
              }} value={markdownDrafts[selectedUnitIndex] ?? ""} />}
        </div>

      {resourcesOpen && <section aria-label="첨부 자료" className="lesson-resource-section" key={selectedUnit.id ?? selectedUnit.sequence}>
        <div className="editor-subheading"><div><strong>첨부 자료</strong><button className="ghost-button" type="button" onClick={()=>setResourcesOpen(false)}>본문으로 돌아가기</button><span>이미지와 영상은 본문에 바로 표시됩니다. 문서와 링크도 추가할 수 있습니다.</span></div><IconButton label="자료 추가" onClick={() => { setMediaPosition(null); setResourceModalOpen(true); }} type="button"><Paperclip aria-hidden="true" size={17} /></IconButton></div>
        {selectedUnit.resources.length === 0 ? <div className="lesson-resource-empty">첨부된 자료가 없습니다.</div> : (
          <div className="lesson-resource-list">
            {selectedUnit.resources.map((resource) => (
              <div className="lesson-resource-row" key={resource.id}>
                <span className="lesson-resource-icon">{resource.kind === "link" ? <Link2 size={16} /> : <BookOpenText size={16} />}</span>
                <div><strong>{resource.title}</strong><small>{resource.kind === "link" ? resource.href : resource.fileName}</small></div>
                <StatusBadge status={resource.visibility} />
                {resource.uploadId && isLessonMedia(resource.contentType) && !selectedUnit.blocks.some(block => lessonBlockUploadIds(block).includes(resource.uploadId!)) && <button className="ghost-button" onClick={() => {
                  updateSelectedUnit((unit) => ({ ...unit, blocks: [...unit.blocks, { id: `media-${crypto.randomUUID()}`, type: "media", uploadId: resource.uploadId!, alt: resource.title }] }));
                  setResourcesOpen(false); setEditMode("blocks"); onNotify("본문 마지막에 자료를 삽입했습니다. 저장하면 학생 교안에 반영됩니다.");
                }} type="button">본문에 삽입</button>}
                {resource.kind === "link" && <a aria-label={`${resource.title} 열기`} className="icon-button" href={resource.href} rel="noreferrer" target="_blank"><ExternalLink size={16} /></a>}
                {canDelete && <IconButton label={`${resource.title} 삭제`} tone="danger" disabled={isPending} onClick={async () => {
                  if (!await confirm({ title: "자료를 삭제할까요?", description: "첨부 자료와 본문 참조가 삭제되며 되돌릴 수 없습니다.", confirmLabel: "자료 삭제" })) return;
                  const nextUnits = units.map((unit, index) => index === selectedUnitIndex ? { ...unit, resources: unit.resources.filter((item) => item.id !== resource.id), blocks: removeLessonUpload(unit.blocks, resource.uploadId) } : unit);
                  setUnits(nextUnits); onNotify("첨부 자료를 삭제했습니다. 변경 내용을 자동 저장합니다.");
                }}><Trash2 aria-hidden="true" size={16} /></IconButton>}
              </div>
            ))}
          </div>
        )}
      </section>}

            </div>
          </section>
          <div data-activity className={styles.exercisePanel} aria-label="실습 편집 영역" role="region">
          <LessonExerciseEditor lessonId={lesson.id} onRunCode={onRunCode} guide={guide} key={`${selectedUnit.id}:${draft.resetCount}`} focusBlockId={focusBlockId} unit={selectedUnit} onChange={updateSelectedUnit} onInsertImage={target => { setQuestionImageTarget(target); setResourceModalOpen(true); }} />
          </div>
        </ClassroomPanes>
        <ClassroomPager editing index={selectedUnitIndex + 1} total={units.length}
          previous={selectedUnitIndex > 0 ? () => void selectUnit(selectedUnitIndex - 1) : previousChapter}
          next={selectedUnitIndex < units.length - 1 ? () => void selectUnit(selectedUnitIndex + 1) : nextChapter?.go}
          nextChapter={selectedUnitIndex === units.length - 1 ? nextChapter?.title : undefined}
          position={<select className={styles.pageSelect} aria-label="페이지 선택" value={selectedUnitIndex} onChange={event => void selectUnit(Number(event.target.value))}>
            {units.map((unit,index) => <option key={unit.id ?? unit.sequence} value={index}>{index + 1}. {unit.title || "제목 없는 페이지"}{draft.pageDirty(unit) && " (작성 중)"}</option>)}
          </select>}/>
      </> : <div className={styles.empty}><p>아직 페이지가 없습니다.</p><IconButton label="페이지 추가" tone="primary" type="button" onClick={addUnit}><FilePlus2 aria-hidden="true" size={17} /></IconButton></div>}
      {chapterSettingsOpen && <Modal title="챕터 설정" onClose={() => setChapterSettingsOpen(false)}>
        <div className={`${styles.chapterSettings} ${controls.scope}`}>
      <button className="ghost-button" type="button" disabled={!dirty || draft.saving} onClick={() => void restoreSaved()}>서버 저장본으로 되돌리기</button>
      <div className={`${styles.chapterFields} editor-grid`}>
        <label><span>챕터명</span><input aria-label="챕터명" autoComplete="off" name="lesson-chapter-title" onChange={(event) => setLessonDraft((current) => ({ ...current, title: event.target.value }))} value={lessonDraft.title} /></label>
      </div>

      <label className="editor-field">챕터 종류<select aria-label="챕터 종류" value={(lessonDraft.tags ?? draft.base.tags).find(tag => chapterKinds.includes(tag)) ?? ""}
        onChange={e => setLessonDraft(current=>({...current,tags:[...(current.tags ?? draft.base.tags).filter(tag=>!chapterKinds.includes(tag)),...(e.target.value?[e.target.value]:[])]}))}>
        <option value="">종류 없음</option>{chapterKinds.map(kind=><option key={kind} value={kind}>{kind}</option>)}</select></label>
      <label className="editor-field"><span>챕터 설명</span><textarea aria-label="챕터 설명" autoComplete="off" name="lesson-chapter-summary" onChange={(event) => setLessonDraft((current) => ({ ...current, summary: event.target.value }))} value={lessonDraft.summary} rows={3} /></label>

        <button className="primary-button" type="button" onClick={() => setChapterSettingsOpen(false)}>완료</button></div>
      </Modal>}
      </>}
      {printOpen && <LessonPrint lesson={previewLesson} allowAnswers onClose={() => setPrintOpen(false)} />}
      {resourceModalOpen && <LessonResourceModal mediaKind={richInsertion.current ? mediaKind : undefined} imagesOnly={questionImageTarget !== null} mediaOnly={richInsertion.current !== null || mediaPosition !== null || markdownInsertion !== null || questionImageTarget !== null} isPending={isPending} onClose={() => {
        if (markdownInsertion) setMarkdownCursor({ position: markdownInsertion.cursor });
        richInsertion.current = null;
        setResourceModalOpen(false); setMediaPosition(null); setMediaReplaceId(null); setQuestionImageTarget(null); setMarkdownInsertion(null);
      }} onUploadAttachment={onUploadAttachment} onSave={async (resource) => {
        if (richInsertion.current) {
          if (!resource.uploadId || !isLessonMedia(resource.contentType)) throw new Error("이미지 또는 영상 파일을 선택해 주세요.");
          updateSelectedUnit(unit => ({ ...unit, resources: [...unit.resources, resource] }));
          const insert = richInsertion.current; richInsertion.current = null; insert(resource);
          setResourceModalOpen(false); return;
        }
        if (questionImageTarget) {
          if (!isQuestionImageResource(resource)) throw new Error("문제에 넣을 학생 공개 이미지 파일을 선택해 주세요.");
          const target = questionImageTarget;
          updateSelectedUnit(unit => {
            const blocks = unit.blocks.map(block => block.type === "question" && block.id === target.blockId ? setQuestionImage(block, { uploadId: resource.uploadId!, alt: "" }, target.choiceIndex) : block);
            return { ...unit, blocks, resources: [...retainQuestionResources(unit.blocks, blocks, unit.resources), resource] };
          });
          setQuestionImageTarget(null); setResourceModalOpen(false);
          onNotify("문제에 이미지를 넣었습니다. 저장하면 학생 교안에 반영됩니다."); return;
        }
        if (markdownInsertion) {
          if (!resource.uploadId || !isLessonMedia(resource.contentType)) throw new Error("본문에 삽입할 이미지 또는 영상 파일을 선택해 주세요.");
          const inserted = insertMarkdownMedia(markdownInsertion.markdown, markdownInsertion.position, resource.uploadId, resource.title);
          updateMarkdown(inserted.markdown);
          updateSelectedUnit(unit => ({ ...unit, resources: [...unit.resources, resource] }));
          setMarkdownCursor({ position: inserted.cursor }); setMarkdownInsertion(null); setResourceModalOpen(false);
          onNotify("본문에 삽입했습니다. 저장하면 학생 교안에 반영됩니다."); return;
        }
        if (mediaPosition !== null) {
          if (!resource.uploadId || !isLessonMedia(resource.contentType)) throw new Error("본문에 삽입할 이미지 또는 영상 파일을 선택해 주세요.");
          updateSelectedUnit(unit => {
            const media = { id: mediaReplaceId ?? `media-${crypto.randomUUID()}`, type: "media" as const, uploadId: resource.uploadId!, alt: resource.title };
            const body = unit.blocks.filter(block => !isLessonExercise(block));
            const blocks = mediaReplaceId ? unit.blocks.map(block => block.id === mediaReplaceId ? media : block) : [...body.slice(0, mediaPosition), media, ...body.slice(mediaPosition), ...unit.blocks.filter(isLessonExercise)];
            return { ...unit, resources: [...unit.resources, resource], blocks, gradingRules: validRules(blocks, unit.gradingRules), answerRules: unit.answerRules?.filter(rule => rule.blockId !== mediaReplaceId) };
          });
          setResourceModalOpen(false); setMediaPosition(null); setMediaReplaceId(null); setQuestionImageTarget(null); onNotify("본문에 삽입했습니다. 저장하면 학생 교안에 반영됩니다."); return;
        }
        const inlineMedia = resource.uploadId && isLessonMedia(resource.contentType)
          ? { id: `media-${crypto.randomUUID()}`, type: "media" as const, uploadId: resource.uploadId, alt: resource.title } : null;
        const nextUnits = units.map((unit, index) => index === selectedUnitIndex ? { ...unit, resources: [...unit.resources, resource], blocks: inlineMedia ? [...unit.blocks, inlineMedia] : unit.blocks } : unit);
        setUnits(nextUnits); setResourceModalOpen(false);
        if (inlineMedia) { setResourcesOpen(false); setEditMode("blocks"); }
        onNotify(inlineMedia ? "이미지와 영상을 본문에 추가했습니다." : "첨부 자료를 추가했습니다");
      }} />}
      {(errorFeedback.toast || saveFeedback.toast) && <div className={styles.feedback}>{errorFeedback.toast || saveFeedback.toast}</div>}
    </article>
  );
}

function validRules(blocks: LessonUnit["blocks"], rules: LessonUnit["gradingRules"] = []) {
  const pythonIds = new Set(blocks.filter((block) => isLessonPracticeCode(block) && block.language === "python").map((block) => block.id));
  return rules.filter((rule) => pythonIds.has(rule.blockId));
}
