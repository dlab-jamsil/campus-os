import { useRef, useState } from "react";
import type { Lesson, LessonGradingRule, LessonUnit } from "../../entities/models";
import { getLessonUnits } from "../../entities/lesson/lesson-content";
import { getLessonReadingBlocks } from "../../entities/lesson/reading-media";
import { Modal } from "../../shared/ui/Modal";
import { LessonContentBlocks } from "./LessonContentBlocks";
import { LessonInlineText } from "./LessonInlineText";
import { LessonMedia } from "./LessonMedia";
import { exerciseLabel, isLessonExercise } from "./LessonExerciseTabs";
import styles from "./LessonPrint.module.css";

export function LessonPrint({ lesson, allowAnswers = false, onClose }: { lesson: Lesson; allowAnswers?: boolean; onClose: () => void }) {
  const [includeAnswers, setIncludeAnswers] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [error, setError] = useState("");
  const documentRef = useRef<HTMLDivElement>(null);
  const prepare = async () => {
    if (printing || !documentRef.current) return;
    setPrinting(true); setError("");
    try {
      const root = documentRef.current;
      // Load every image before opening the browser's print/save dialog, including offscreen pages.
      const deadline = Date.now() + 15000;
      while (root.querySelector('[data-media-state="loading"]')) {
        if (!root.isConnected) return;
        if (Date.now() >= deadline) throw new Error("이미지를 아직 불러오는 중입니다. 연결 상태를 확인한 뒤 다시 저장해 주세요.");
        await new Promise(resolve => setTimeout(resolve, 100));
      }
      if (root.querySelector('[data-media-state="error"]')) throw new Error("불러오지 못한 이미지가 있습니다. 아래 자료를 다시 불러온 뒤 저장해 주세요.");
      const images = Array.from(root.querySelectorAll("img"));
      images.forEach(image => { image.loading = "eager"; });
      await Promise.race([Promise.all([document.fonts.ready, ...images.map(image => image.decode())]), new Promise((_, reject) => setTimeout(() => reject(new Error("이미지나 글꼴 준비가 지연되고 있습니다. 잠시 후 다시 저장해 주세요.")), 15000))]);
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      if (!root.isConnected) return;
      const title = document.title;
      document.title = `${lesson.title || "교안"}${includeAnswers && allowAnswers ? "-정답포함" : ""}`;
      try { window.print(); } finally { document.title = title; }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "PDF를 준비하지 못했습니다. 다시 시도해 주세요."); }
    finally { setPrinting(false); }
  };
  return <Modal title="교안 PDF 저장" className={styles.dialog} onClose={onClose} dismissOnBackdrop={false}>
    <div className={styles.controls}>
      <p>이 챕터의 모든 페이지를 저장합니다. 인쇄 창에서 대상을 <strong>PDF로 저장</strong>으로 선택하세요.</p>
      {allowAnswers && <label><input type="checkbox" checked={includeAnswers} onChange={event => setIncludeAnswers(event.target.checked)} />정답과 코드 채점 기준 포함</label>}
      {error && <p role="alert">{error}</p>}
      <button className="primary-button" disabled={printing} type="button" onClick={() => void prepare()}>{printing ? "이미지·글꼴 준비 중…" : "인쇄 · PDF로 저장"}</button>
    </div>
    <div className={styles.document} ref={documentRef} aria-label="PDF 미리보기">
      <header><h1>{lesson.title || "제목 없는 챕터"}</h1>{lesson.summary && <p>{lesson.summary}</p>}{allowAnswers && includeAnswers && <strong>교사용 · 정답 포함</strong>}</header>
      {getLessonUnits(lesson).map((unit, index) => <PrintUnit key={unit.id ?? index} unit={unit} index={index} includeAnswers={allowAnswers && includeAnswers} />)}
    </div>
  </Modal>;
}
function PrintUnit({ unit, index, includeAnswers }: { unit: LessonUnit; index: number; includeAnswers: boolean }) {
  const blocks = getLessonReadingBlocks(unit);
  const exercises = blocks.filter(isLessonExercise);
  return <section className={styles.unit}>
    <h2>{index + 1}. {unit.title || "제목 없는 페이지"}</h2>
    <LessonContentBlocks blocks={blocks.filter(block => !isLessonExercise(block))} />
    {exercises.map((block, questionIndex) => <section className={styles.question} key={block.id}>
      <h3>{exerciseLabel(block, questionIndex)}</h3>
      {block.type === "question" ? <>
        <p><LessonInlineText text={block.prompt || (block.promptImage ? "그림을 보고 답하세요." : "작성 중인 문제")} /></p>
        {block.promptImage && <LessonMedia {...block.promptImage} eager />}
        {block.kind === "choice" ? <ol>{block.choices.map((choice, choiceIndex) => <li key={choiceIndex}><LessonInlineText text={choice} />{block.choiceImages?.[choiceIndex] && <LessonMedia {...block.choiceImages[choiceIndex]!} eager />}</li>)}</ol> : <div className={styles.answerSpace}>답:</div>}
        {includeAnswers && <div className={styles.answer}><strong>정답</strong><p>{block.kind === "essay" ? "선생님 확인" : unit.answerRules?.find(rule => rule.blockId === block.id)?.acceptedAnswers.join(" / ") || "아직 설정하지 않았습니다."}</p></div>}
      </> : <>
        <pre className={styles.code}>{block.code || "# 코드를 작성하세요"}</pre>
        {includeAnswers && <GradingCriteria rule={unit.gradingRules?.find(rule => rule.blockId === block.id)} />}
      </>}
    </section>)}
  </section>;
}


function GradingCriteria({ rule }: { rule?: LessonGradingRule }) {
  return <div className={styles.answer}><strong>코드 채점 기준</strong>
    {rule ? rule.tests.map((test, index) => <div key={index}><p>테스트 {index + 1}</p>
      {rule.comparison === "CODE_LINES" ? <pre>확인할 코드 줄: {test.expectedOutput}</pre> :
        <pre>입력: {test.input || "(없음)"}{"\n"}{rule.comparison === "OUTPUT_CONTAINS" ? "차례로 포함할 문장" : "기대 출력"}: {test.expectedOutput}</pre>}
    </div>) : <p>아직 설정하지 않았습니다.</p>}
  </div>;
}
