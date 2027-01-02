import type { StudioApi } from "../../entities/lesson/classroom-studio";
import { isLessonPracticeCode } from "../../entities/lesson/code-purpose";
import { useLessonActivity } from "./useLessonActivity";
import { ClassroomGuide } from "./ClassroomGuide";
import { isLessonExercise } from "../../entities/lesson/exercises";
import { visibleLessonBlocks } from "../../entities/lesson/page-settings";
import { useContext } from "react";
import { LessonLearningContext } from "./lesson-learning-context";
import { CheckCircle2, ExternalLink } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Lesson, LessonCodeRunInput, LessonCodeRunResult, LessonCodeRuntimeQuery, LessonCodeSubmissionInput, LessonCodeSubmissionResult, LessonProgress, LessonTutoringAccess, LessonUnit, LessonUnitProgress } from "../../entities/models";
import { getLessonUnits } from "../../entities/lesson/lesson-content";
import { getLessonReadingBlocks, isInlineLessonResource } from "../../entities/lesson/reading-media";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { LessonStudyWorkspace } from "./LessonStudyWorkspace";
import styles from "./LessonPreviews.module.css";

export function StudentLessonPreview({ studio, activeUnitId, lesson, onActiveUnitChange, onCompleteUnit, onLoadProgress, onProgressChange, onRunCode, onSubmitCode, runtimeQuery, tutoring }: {
  studio?: StudioApi | null;
  activeUnitId?: string | null;
  lesson: Lesson;
  onActiveUnitChange?: (unitId: string, replace?: boolean) => void;
  onCompleteUnit?: (input: { lessonId: string; unitId: string }) => Promise<LessonProgress>;
  onLoadProgress?: (lessonId: string) => Promise<LessonProgress>;
  onProgressChange?: (progress: LessonProgress) => void;
  onRunCode?: (input: LessonCodeRunInput) => Promise<LessonCodeRunResult>;
  onSubmitCode?: (input: LessonCodeSubmissionInput) => Promise<LessonCodeSubmissionResult>;
  runtimeQuery?: LessonCodeRuntimeQuery;
  tutoring?: LessonTutoringAccess;
}) {
  const learning = useContext(LessonLearningContext);
  const [visitError, setVisitError] = useState("");
  const units = getLessonUnits(lesson);
  const [progress, setProgress] = useState<LessonProgress | null>(null);
  const initialUnitIndex = activeUnitId ? units.findIndex((unit) => unit.id === activeUnitId) : -1;
  const [activeUnitIndex, setActiveUnitIndex] = useState(initialUnitIndex >= 0 ? initialUnitIndex : 0);
  const [progressError, setProgressError] = useState("");
  const [isProgressLoading, setIsProgressLoading] = useState(Boolean(onLoadProgress));
  const [isCompleting, setIsCompleting] = useState(false);
  const onActiveUnitChangeRef = useRef(onActiveUnitChange);
  const onProgressChangeRef = useRef(onProgressChange);
  const activeUnitIdRef = useRef(activeUnitId);
  onActiveUnitChangeRef.current = onActiveUnitChange;
  onProgressChangeRef.current = onProgressChange;
  activeUnitIdRef.current = activeUnitId;
  useEffect(() => {
    if (progress) onProgressChangeRef.current?.(progress);
  }, [progress]);
  useEffect(() => {
    const requested = activeUnitId ? units.findIndex((unit) => unit.id === activeUnitId) : -1;
    if (requested >= 0) setActiveUnitIndex(requested);
    else if (!onLoadProgress) setActiveUnitIndex(0);
  }, [activeUnitId, lesson.id, onLoadProgress, units]);
  const progressRequest = useRef(0);
  const loadProgress = useCallback(async (propagate = false) => {
    if (!onLoadProgress) return;
    const request = ++progressRequest.current;
    setIsProgressLoading(true); setProgressError("");
    try {
      const next = await onLoadProgress(lesson.id);
      if (request !== progressRequest.current) return;
      setProgress(next);
      const requested = activeUnitIdRef.current ? units.findIndex((unit) => unit.id === activeUnitIdRef.current) : -1;
      const requestedProgress = requested >= 0 ? next.units.find((unit) => unit.unitId === units[requested]?.id) : undefined;
      const requestedIsAvailable = Boolean(requestedProgress);
      const recommended = next.units.findIndex((unit) => !unit.completedAt);
      const nextIndex = requestedIsAvailable ? requested : recommended >= 0 ? recommended : Math.max(0, next.units.length - 1);
      setActiveUnitIndex(nextIndex);
      const unitId = units[nextIndex]?.id;
      if (unitId && unitId !== activeUnitIdRef.current) onActiveUnitChangeRef.current?.(unitId, true);
    } catch (cause) {
      if (request !== progressRequest.current) return;
      setProgressError(cause instanceof Error ? cause.message : "학습 진도를 불러오지 못했습니다.");
      if (propagate) throw cause;
    } finally {
      if (request === progressRequest.current) setIsProgressLoading(false);
    }
  }, [lesson.id, onLoadProgress, units]);
  useEffect(() => { void loadProgress(); return () => { progressRequest.current += 1; }; }, [loadProgress]);

  const activeUnit = units[activeUnitIndex] ?? units[0];
  const blocks = activeUnit ? getLessonReadingBlocks({ ...activeUnit, blocks: visibleLessonBlocks(activeUnit) }) : [];
  const hasActivity = blocks.some(block => block.type === "practice" || isLessonExercise(block));
  const activeProgress = activeUnit ? progress?.units.find((unit) => unit.unitId === activeUnit.id) : undefined;
  const activity = useLessonActivity(learning.isStudent ? learning.access?.activity : undefined, lesson.id, activeProgress?.unitId);
  const applySubmission = (result: LessonCodeSubmissionResult, blockId: string) => { setProgress((current) => {
    if (!current) return current;
    const finalResult: LessonUnitProgress["finalResult"] = result.executionSuccess ? (result.correct ? "CORRECT" : "INCORRECT") : "EXECUTION_ERROR";
    const next: LessonProgress = {
      ...current,
      units: current.units.map((unit, index) => unit.unitId === result.unitId
        ? { ...unit, latestCorrectSubmissionBlockIds: [...latestPassedCodes(unit).filter(id => id !== blockId), ...(result.correct ? [blockId] : [])], lastSubmission:{message:result.message,submittedAt:result.submittedAt}, attemptCount: result.attemptCount, finalResult, completedAt: result.completedAt }
        : result.nextUnitAvailable && index === activeUnitIndex + 1 ? { ...unit, canProceed: true } : unit),
    };
    return next;
  }); void loadProgress(); };
  const continueLearning = async () => {
    if (!activeUnit?.id || !activeProgress || !onCompleteUnit) return;
    if (!activeProgress.completedAt && activeProgress.completionType === "READING") {
      setIsCompleting(true); setProgressError("");
      try {
        const nextProgress = await onCompleteUnit({ lessonId: lesson.id, unitId: activeUnit.id });
        setProgress(nextProgress);
        if (!hasActivity && learning.readingHintKey && nextProgress.units.some(unit => unit.unitId === activeUnit.id && unit.completedAt)) {
          try { localStorage.setItem(learning.readingHintKey, "seen"); } catch { /* 저장 제한 환경에서도 진도 저장은 유지한다. */ }
        }
      } catch (cause) { setProgressError(cause instanceof Error ? cause.message : "페이지 완료를 저장하지 못했습니다."); return; }
      finally { setIsCompleting(false); }
    }
  };
  useEffect(() => {
    if (!learning.isStudent || !learning.access || !activeUnit?.id) return;
    let active = true;
    setVisitError("");
    void learning.access.visit({ lessonId: lesson.id, unitId: activeUnit.id }).catch(() => { if (active) setVisitError("학습 위치를 저장하지 못했습니다. 페이지를 다시 열면 재시도합니다."); });
    return () => { active = false; };
  }, [learning.isStudent, learning.access, lesson.id, activeUnit?.id]);

  return (
    <LessonLearningContext.Provider value={{ ...learning, answers: activeProgress?.answers, onAnswered: () => loadProgress(true) }}>
    <article ref={activity.root} className={styles.lessonPreview}>
      {visitError && <p role="status">{visitError}</p>}
      {units.length === 0 && <p role="status">아직 등록된 페이지가 없습니다.</p>}
      <section aria-label="페이지 학습" className={styles.learningFlow}>
        {isProgressLoading && !progress && <div className={styles.progressState} role="status">학습 진도를 불러오는 중입니다…</div>}
        {progressError && <div className={styles.progressError} role="alert"><span>{progressError}</span><button className="ghost-button" type="button" onClick={()=>void loadProgress()}>다시 불러오기</button></div>}
        {activeUnit && (!onLoadProgress || activeProgress) && <StudentLessonUnit blocks={blocks} courseId={lesson.courseId} index={activeUnitIndex} lessonId={lesson.id} onRunCode={onRunCode} onSubmitCode={onSubmitCode} onSubmitted={onLoadProgress ? applySubmission : undefined} progress={activeProgress} runtimeQuery={runtimeQuery} total={units.length} tutoring={tutoring} unit={activeUnit}/>}
        {activeProgress && (
          <div aria-label="학습 상태" className={styles.statusBar}>
            {activeProgress.guideAvailable && studio && activeUnit.id && <ClassroomGuide key={activeUnit.id} api={studio} unit={activeUnit.id} editable={false} onRead={activity.readGuide} />}
            {!activeProgress.completedAt && activeProgress.completionType === "READING" && (blocks.some(isLessonPracticeCode)
              ? <span>자동 채점이 없는 실습입니다. 작성한 코드를 선생님께 보여 주세요.</span>
              : <CompletionAction key={activeUnit.id} hasActivity={hasActivity} exercise={blocks.some(isLessonExercise)} hintKey={learning.readingHintKey} saving={isCompleting} onComplete={continueLearning} />)}
            {activeProgress.completedAt && <span className={styles.lessonComplete}><CheckCircle2 aria-hidden="true" size={17} /> {activeProgress.finalResult === "INCORRECT" || activeProgress.finalResult === "EXECUTION_ERROR" || activeProgress.answers?.some(a => a.status === "INCORRECT" || a.status === "REVISION") ? "제출 완료" : "페이지 완료"}</span>}
            {!activeProgress.completedAt && activeProgress.answers?.some(a => a.status === "PENDING") && <span>선생님 확인 대기</span>}
          </div>
        )}
      </section>
    </article>
    </LessonLearningContext.Provider>
  );
}

function latestPassedCodes(unit?: LessonUnitProgress): string[] {
  if (!unit) return [];
  if (unit.latestCorrectSubmissionBlockIds) return unit.latestCorrectSubmissionBlockIds;
  // Older servers report only the last page result and the set of codes ever passed.
  if (unit.submissionBlockIds?.length === 1 && unit.finalResult) {
    return unit.finalResult === "CORRECT" ? unit.submissionBlockIds : [];
  }
  return unit.finalResult === "INCORRECT" || unit.finalResult === "EXECUTION_ERROR" ? [] : unit.correctSubmissionBlockIds ?? [];
}

function StudentLessonUnit({ blocks, courseId, index, lessonId, onRunCode, onSubmitCode, onSubmitted, progress, runtimeQuery, total, tutoring, unit }: { blocks: LessonUnit["blocks"]; courseId?: string; index: number; lessonId: string; onRunCode?: (input: LessonCodeRunInput) => Promise<LessonCodeRunResult>; onSubmitCode?: (input: LessonCodeSubmissionInput) => Promise<LessonCodeSubmissionResult>; onSubmitted?: (result: LessonCodeSubmissionResult, blockId: string) => void; progress?: LessonUnitProgress; runtimeQuery?: LessonCodeRuntimeQuery; total: number; tutoring?: LessonTutoringAccess; unit: LessonUnit }) {
  const publicResources = unit.resources.filter((resource) => resource.visibility === "학생 공개" && !isInlineLessonResource(resource));
  return <section aria-label={`${unit.title} 학습`} className={styles.unit}>
    <LessonStudyWorkspace reviewed={Boolean(progress?.completedAt || progress?.attemptCount || progress?.answers?.length)} unit={unit} allowResubmit={Boolean(unit.settings)} key={unit.id ?? unit.sequence}  blocks={blocks} courseId={courseId} lessonId={lessonId} onRunCode={onRunCode} onSubmitCode={onSubmitCode} onSubmitted={onSubmitted} pageLabel={`페이지 ${index + 1} / ${total}`} pageTitle={unit.title} runtimeQuery={runtimeQuery} correctSubmissionBlockIds={latestPassedCodes(progress)} submissionBlockIds={progress?.submissionBlockIds} readyQuestionBlockIds={progress?.readyQuestionBlockIds} tutoring={tutoring} unitId={unit.id}>
    {progress?.graded && progress.score != null && <p role="status">페이지 점수 {progress.score}점</p>}
    {progress?.lastSubmission && <details><summary data-disclosure="">최근 코드 제출</summary><p>{progress.lastSubmission.message}</p><time dateTime={progress.lastSubmission.submittedAt}>{new Date(progress.lastSubmission.submittedAt).toLocaleString("ko-KR")}</time></details>}
    {publicResources.length > 0 && <section className="preview-section student-lesson-resources">
      <h3>첨부 자료</h3>
      {publicResources.map((resource) => <div className="student-resource-row" key={resource.id}>
        <div><strong>{resource.title}</strong><span>{resource.kind === "link" ? "웹 링크" : resource.fileName}</span></div>
        {resource.href ? <a className="ghost-button" href={resource.href} rel="noreferrer" target="_blank"><ExternalLink aria-hidden="true" size={15} /> {resource.kind === "link" ? "열기" : "파일 보기"}</a> : <span>파일을 열 수 없습니다</span>}
      </div>)}
    </section>}
    </LessonStudyWorkspace>
  </section>;
}

function CompletionAction({ exercise, hasActivity, hintKey, saving, onComplete }: { exercise: boolean; hasActivity: boolean; hintKey?: string; saving: boolean; onComplete: () => Promise<void> }) {
  const [showHint] = useState(() => {
    if (hasActivity) return false;
    try { return Boolean(hintKey && !localStorage.getItem(hintKey)); } catch { return true; }
  });
  return <>
    {showHint && <small className={styles.hint} id="reading-hint">다 읽었다면 ‘읽기 완료’를 눌러 진도를 저장하세요.</small>}
    <button className="primary-button" aria-describedby={showHint ? "reading-hint" : undefined} disabled={saving} onClick={() => void onComplete()} type="button">
      <CheckCircle2 aria-hidden="true" size={17} />{saving ? "저장 중…" : exercise ? "실습 완료" : hasActivity ? "활동 완료" : "읽기 완료"}
    </button>
  </>;
}
