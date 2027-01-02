import { useReadingReveal } from "./useReadingReveal";
import { webExample, webTemplate } from "./web-lab";
import { lazyWithRetry } from "../../shared/lib/lazy-with-retry";
import { Suspense, useMemo, useContext, useEffect, useRef, useState } from "react";
import type { LessonCodeRunInput, LessonCodeRunResult, LessonCodeRuntimeQuery, LessonCodeSubmissionInput, LessonCodeSubmissionResult, LessonContentBlock, LessonUnit, LessonTutoringAccess } from "../../entities/models";
import { ClassroomPanes, InitialExercise } from "./ClassroomPanes";
import { CircleCheck } from "lucide-react";
import { createPortal } from "react-dom";
import { ExecutableCodeBlock } from "./ExecutableCodeBlock";
import { LessonInlineText } from "./LessonInlineText";
import { LessonContentBlocks } from "./LessonContentBlocks";
import { LessonExerciseTabs, isLessonExercise } from "./LessonExerciseTabs";
import { LessonQuestion } from "./LessonQuestion";
import { LessonLearningContext } from "./lesson-learning-context";
import styles from "./LessonPreviews.module.css";
import exerciseStyles from "./LessonExercises.module.css";
import { brandAssetUrl } from "../../shared/config/brand";
import { OptionalImage } from "../../shared/ui/OptionalImage";

const WebLab = lazyWithRetry(() => import("./WebLab"));
const celebrationImage = brandAssetUrl("images/lessons/celebration.png");

export function LessonStudyWorkspace({ children, reviewed, allowResubmit, unit, blocks, courseId, lessonId, onRunCode, onSubmitCode, onSubmitted, pageLabel, pageTitle, runtimeQuery, correctSubmissionBlockIds, submissionBlockIds, readyQuestionBlockIds, tutoring, unitId }: {
  children: React.ReactNode;
  reviewed: boolean;
  unit: LessonUnit;
  allowResubmit?: boolean;
  blocks: LessonContentBlock[];
  courseId?: string;
  lessonId: string;
  onRunCode?: (input: LessonCodeRunInput) => Promise<LessonCodeRunResult>;
  onSubmitCode?: (input: LessonCodeSubmissionInput) => Promise<LessonCodeSubmissionResult>;
  onSubmitted?: (result: LessonCodeSubmissionResult, blockId: string) => void;
  pageLabel: string;
  pageTitle: string;
  runtimeQuery?: LessonCodeRuntimeQuery;
  submissionBlockIds?: string[];
  correctSubmissionBlockIds?: string[];
  readyQuestionBlockIds?: string[];
  tutoring?: LessonTutoringAccess;
  unitId?: string;
}) {
  const { answers, isStudent, readingHintKey } = useContext(LessonLearningContext);
  const original = blocks.filter(isLessonExercise);
  const practice = original.length === 1 ? original[0] : undefined;
  const template = webTemplate(blocks);
  const source = useMemo(() => webExample(template), [template]);
  const web = source && practice?.type === "code" && practice.language === "javascript"
    ? { ...practice, id: practice.id + "-web", tabTitle: "웹 실습" } : undefined;
  const exercises = web && practice ? [web, { ...practice, tabTitle: practice.tabTitle || "콘솔 실습" }] : original;
  const body = blocks.filter(block => !isLessonExercise(block));
  const first = body[0];
  const heading = first?.type === "heading" && (unit.settings || first.text.trim() === pageTitle.trim()) ? first : undefined;
  const readingBlocks = heading ? body.slice(1) : body;
  const requested = useContext(InitialExercise);
  const initial = exercises.find(block => block.id === requested);
  const [selection, setSelectedId] = useState(initial?.id ?? "");
  const selectedId = exercises.some(b => b.id === selection) ? selection : exercises[0]?.id ?? "";
  const [mobilePane, setMobilePane] = useState<"reading" | "activity">(initial ? "activity" : "reading");

  const reviewOpens = unit.studyOptions?.openOnReview !== false;
  const reveal = useReadingReveal(
    isStudent && !initial && !unit.studyOptions?.showExercisesImmediately && !(reviewOpens && reviewed) && !!readingBlocks.length && !!exercises.length,
    reviewOpens && readingHintKey && unitId ? `${readingHintKey}:activity:${lessonId}:${unitId}` : undefined,
  );
  const showActivity = exercises.length > 0 && !reveal.waiting;
  const passedSubmission = useRef(false);
  const [celebrating, setCelebrating] = useState(false);

  useEffect(() => {
    if (!celebrating) return;
    const timer = window.setTimeout(() => setCelebrating(false), 1500);
    return () => window.clearTimeout(timer);
  }, [celebrating]);

  const assessed = original.filter(block => (block.type === "question" ? readyQuestionBlockIds?.includes(block.id) ?? true : submissionBlockIds?.includes(block.id)));
  const solved = assessed.filter(block => block.type === "question" ? answers?.some(answer => answer.blockId === block.id && (answer.status === "CORRECT" || answer.status === "APPROVED")) : correctSubmissionBlockIds?.includes(block.id)).map(block => block.id);
  const allCorrect = assessed.length > 0 && solved.length === assessed.length;
  const previousAllCorrect = useRef(allCorrect);
  useEffect(() => {
    if (isStudent && allCorrect && !previousAllCorrect.current && passedSubmission.current) setCelebrating(true);
    passedSubmission.current = false;
    previousAllCorrect.current = allCorrect;
  }, [allCorrect, isStudent]);
  const gradedProblems = assessed.some(block => block.type === "code" || block.kind !== "essay");
  const successLabel = gradedProblems ? "실습 통과" : "활동 완료";
  return <div className={styles.studyWorkspace}>
    {showActivity && !reveal.expanded && <div className={styles.paneSwitch} role="group" aria-label="학습 영역">
      <button type="button" aria-pressed={mobilePane === "reading"} onClick={() => setMobilePane("reading")}>교안</button>
      <button type="button" aria-pressed={mobilePane === "activity"} onClick={() => setMobilePane("activity")}>실습</button>
    </div>}
    <ClassroomPanes className={reveal.expanded ? styles.expanded : ""} split={showActivity} activityOnly={showActivity && mobilePane === "activity"}>
    <section ref={reveal.paper} data-reading-first={reveal.waiting || undefined} data-paper tabIndex={0} aria-label="교안 설명" className={styles.explanationPane}>
      <header className={styles.workspaceUnitHeading}><span>{pageLabel}</span><h3 style={heading?.align ? {textAlign:heading.align} : undefined}><LessonInlineText text={heading?.text || pageTitle || "제목 없는 페이지"}/></h3>{unit.settings?.subtitle && <p>{unit.settings.subtitle}</p>}{unit.settings && (!isStudent || unit.settings.graded) && ["code","quiz"].includes(unit.settings.lessonType) && <small>{unit.settings.graded ? "성적 반영" : "성적 제외"}</small>}</header>
      <LessonContentBlocks runtimeQuery={runtimeQuery} studyOptions={unit.studyOptions} onRunCode={onRunCode} blocks={readingBlocks} lessonId={lessonId} unitId={unitId} />
      {children}
      {reveal.waiting && <div ref={reveal.end} className={styles.readingEnd} />}
    </section>
    {showActivity && <aside data-activity tabIndex={0} aria-label="문제 풀이" className={`${exerciseStyles.pane} ${exerciseStyles.studyPane}`}>
        <div className={exerciseStyles.heading} data-single={exercises.length === 1}><h3>{exercises.find(b=>b.id===selectedId)?.type === "code" ? "코드 실습" : "문제 풀이"}</h3>{isStudent && assessed.length > 0 && <span className={exerciseStyles.progressBadge} data-passed={allCorrect} aria-live="polite">{allCorrect && <CircleCheck size={17} aria-hidden="true"/>}{allCorrect ? successLabel + " · " : ""}{solved.length} / {assessed.length}{gradedProblems ? " 정답" : " 완료"}</span>}</div>
        <LessonExerciseTabs blocks={exercises} selectedId={selectedId} onSelect={setSelectedId} solved={solved}>{block => block === web && source
          ? <Suspense fallback={<p>웹 실습 준비 중…</p>}><WebLab active={selectedId === web.id} example={source} key={unitId + web.id} /></Suspense>
          : block.type === "question" ? <LessonQuestion onGraded={passed => { passedSubmission.current = passed; }} previewRule={isStudent ? undefined : unit.answerRules?.find(rule => rule.blockId === block.id)} allowResubmit={allowResubmit} block={block} lessonId={lessonId} unitId={unitId} ready={readyQuestionBlockIds?.includes(block.id)} /> : <ExecutableCodeBlock autoFocus={mobilePane === "activity" && block === initial && selectedId === block.id} fillAvailableSpace blockId={block.id} courseId={courseId} initialCode={block.code} language={block.language} lessonId={lessonId} onRun={onRunCode} onSubmit={block.language === "python" && submissionBlockIds?.includes(block.id) ? onSubmitCode : undefined} onSubmitted={result => { passedSubmission.current = result.correct; onSubmitted?.(result, block.id); }} runtimeQuery={runtimeQuery} tutoring={tutoring} unitId={unitId} />}</LessonExerciseTabs>
      </aside>}
    </ClassroomPanes>
    {celebrating && createPortal(
      <div className={exerciseStyles.celebration} role="status" aria-label={gradedProblems ? "이 페이지의 실습을 통과했어요!" : "이 페이지의 활동을 완료했어요!"}>
        {celebrationImage ? <OptionalImage src={celebrationImage} width={1536} height={1024} /> : null}
        <strong><CircleCheck aria-hidden="true" size={22} />{gradedProblems ? "문제를 모두 해결했어요." : "활동을 모두 마쳤어요."}</strong>
      </div>, document.body)}
  </div>;
}
