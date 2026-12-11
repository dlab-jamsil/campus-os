import { useContext } from "react";
import { DeletionContext } from "../../entities/deletion/model/deletion-context";
import { SlidersHorizontal } from "lucide-react";
import { ClassroomCodeAuthoring } from "./ClassroomCodeAuthoring";
import activity from "./ClassroomActivityEditor.module.css";
import { visibleLessonBlocks } from "../../entities/lesson/page-settings";
import { ClassroomQuizEditor } from "./ClassroomQuizEditor";
import type { PageGuideEditor } from "./usePageGuideEditor";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { FollowExercisePicker } from "./FollowExercisePicker";
import type { LessonUnit, LessonCodeLanguage } from "../../entities/models";
import { retainQuestionResources, setQuestionImage } from "../../entities/lesson/question-images";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import { LessonExerciseTabs, isLessonExercise, type LessonExercise } from "./LessonExerciseTabs";
import { QuestionImageField, type QuestionImageTarget } from "./QuestionImageField";
import { LessonExerciseAdd, type LessonExerciseKind } from "./LessonExerciseAdd";
import styles from "./LessonExercises.module.css";

export function LessonExerciseEditor({ lessonId, onRunCode, unit, onChange, onInsertImage, focusBlockId, guide }: { lessonId:string; onRunCode:(input:import("../../entities/models").LessonCodeRunInput)=>Promise<import("../../entities/models").LessonCodeRunResult>; guide: PageGuideEditor; focusBlockId?: string | null; unit: LessonUnit; onChange: (update: (unit: LessonUnit) => LessonUnit) => void; onInsertImage: (target: QuestionImageTarget) => void }) {
  useEffect(() => { guide.open(); }, [unit.id]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [picking,setPicking]=useState(false);
  const exercises = visibleLessonBlocks(unit).filter(isLessonExercise);
  const [selectedId, setSelectedId] = useState(exercises[0]?.id ?? "");
  const pane = useRef<HTMLElement>(null);
  const focusAfterSelection = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (!focusBlockId || !exercises.some(block => block.id === focusBlockId)) return;
    focusAfterSelection.current = focusBlockId;
    setSelectedId(focusBlockId);
  }, [focusBlockId]);
  useLayoutEffect(() => {
    if (focusAfterSelection.current !== selectedId) return;
    focusAfterSelection.current = null;
    const editor = pane.current?.querySelector<HTMLElement>(settingsOpen ? '[aria-label="문제 탭 이름"]' : '[data-activity-fields] :is(textarea, input:not([type=radio]), [contenteditable=true])');
    editor?.focus();
  }, [selectedId, focusBlockId, settingsOpen]);
  const canDelete = useContext(DeletionContext)?.canEditLessons === true;
  const confirm = useConfirmation();
  const update = (block: LessonExercise) => onChange(current => {
    const blocks = current.blocks.map(item => item.id === block.id ? block : item);
    const previous = current.blocks.find(item => item.id === block.id);
    const answerRules = current.answerRules
      ?.filter(rule => rule.blockId !== block.id || (block.type === "question" && block.kind !== "essay" && previous?.type === "question" && previous.kind === block.kind))
      .map(rule => rule.blockId === block.id && block.type === "question" && block.kind === "choice"
        ? { ...rule, compactText: undefined } : rule);
    const gradingRules = current.gradingRules?.filter(rule =>
      rule.blockId !== block.id || block.type === "code" && block.language === "python");
    return { ...current, blocks, answerRules, gradingRules, resources: retainQuestionResources(current.blocks, blocks, current.resources) };
  });
  const add = (kind: LessonExerciseKind) => {
    if (kind === "follow") {
      setPicking(true);
      return;
    }
    const id = `exercise-${crypto.randomUUID()}`;
    const next: LessonExercise = kind === "code"
      ? { id, type: "code", language: "python", purpose: "practice", code: "" }
      : { id, type: "question", kind: kind === "pad" ? "essay" : kind, required: kind === "pad",
          prompt: kind === "pad" ? "자유롭게 작성해 보세요." : "", choices: kind === "choice" ? ["", ""] : [],
          ...(kind === "pad" ? { padStarter: "", tabTitle: "자유 연습장" } : {}) };
    focusAfterSelection.current = next.id;
    onChange(current => ({ ...current, blocks: [...current.blocks, next] }));
    setSelectedId(next.id);
  };
  const activityKind = (block: LessonExercise) => {
    if (block.type === "question") return block.padStarter !== undefined ? "pad" : block.kind === "essay" ? "essay" : "choice";
    return unit.gradingRules?.some(rule => rule.blockId === block.id && rule.comparison === "CODE_LINES") ? "follow" : "code";
  };
  const active = exercises.find(block => block.id === selectedId) ?? exercises[0];
  const chooseActivity = (kind: "code" | "choice" | "pad" | "follow") => {
    const found = exercises.find(block => activityKind(block) === kind);
    setPicking(false);
    if (found) setSelectedId(found.id); else add(kind);
  };
  const remove = async (id: string) => {
    if (!canDelete) return;
    if (!await confirm({ title: "문제를 삭제할까요?", description: "이 문제의 내용과 정답 설정이 삭제되며 되돌릴 수 없습니다. 문항 답안·코드 제출이 있으면 삭제를 저장할 수 없습니다.", confirmLabel: "문제 삭제" })) return;
    onChange(current => { const blocks = current.blocks.filter(block => block.id !== id); return { ...current, blocks, resources: retainQuestionResources(current.blocks, blocks, current.resources), answerRules: current.answerRules?.filter(rule => rule.blockId !== id), gradingRules: current.gradingRules?.filter(rule => rule.blockId !== id) }; });
  };
  const codeFields = (block: Extract<LessonExercise, { type: "code" }>) =>
    <ClassroomCodeAuthoring key={block.id} block={block} lessonId={lessonId}
      unit={unit} update={update} guide={guide} onRun={onRunCode}
      onAddSteps={() => setPicking(true)} onRules={rules => onChange(current => ({ ...current, gradingRules: [...(current.gradingRules ?? []).filter(rule => rule.blockId !== block.id), ...rules] }))}/>;
  const picker = picking && <FollowExercisePicker unit={unit} onClose={()=>setPicking(false)} onAdd={addition=>{
      onChange(current=>({...current,blocks:[...current.blocks,...addition.blocks],gradingRules:[...(current.gradingRules??[]),...addition.rules]}));
      setSelectedId(addition.rules[0].blockId);setPicking(false);
    }}/>;
  const kindsAvailable = !unit.settings || ["book", "practice"].includes(unit.settings.lessonType);
  function renderExercise(block: LessonExercise) {
    const options = settingsOpen && <div className={activity.options} role="group" aria-label="선택한 문제 설정">
      <label>탭 이름<input aria-label="문제 탭 이름" maxLength={80} value={block.tabTitle ?? ""} onChange={e => update({ ...block, tabTitle:e.target.value })}/></label>
      {block.type === "code" ? <label>코딩 언어<select aria-label="코딩 언어" value={block.language} onChange={e => update({ ...block, language:e.target.value as LessonCodeLanguage })}>
        {["python","javascript","typescript","html","css","text"].map(language => <option key={language}>{language}</option>)}</select></label> :
        <label>문제 유형<select aria-label="문제 유형" value={block.padStarter !== undefined ? "pad" : block.kind} onChange={e => {
          const kind = e.target.value;
          update({ ...block, kind:kind === "pad" ? "essay" : kind as typeof block.kind, padStarter:kind === "pad" ? "" : undefined, choices:kind === "choice" ? ["", ""] : [], choiceImages:undefined });
        }}><option value="choice">객관식</option><option value="short">단답형</option><option value="essay">서술형</option><option value="pad">자유 연습장</option></select></label>}
      {canDelete && <button className={activity.remove} type="button" onClick={() => void remove(block.id)}>문제 삭제</button>}
      {block.type === "code" && <button className="ghost-button" type="button" onClick={async () => {
        if ((unit.gradingRules ?? []).some(rule => rule.blockId === block.id) && !await confirm({ title: "본문 코드 예시로 옮길까요?", description: "이 실습의 제출과 채점 규칙이 해제됩니다. 저장된 학생 코드는 삭제하지 않습니다.", confirmLabel: "본문으로 옮기기" })) return;
        onChange(current => ({ ...current, blocks: current.blocks.map(item => item.id === block.id && item.type === "code" ? { ...item, purpose: "example" } : item), gradingRules: current.gradingRules?.filter(rule => rule.blockId !== block.id) }));
      }}>본문 코드 예시로 옮기기</button>}
    </div>;
    return <>{options}{block.type === "code" ? codeFields(block) : block.kind !== "essay" ?
      <ClassroomQuizEditor block={block} unit={unit} change={onChange} guide={guide} advanced={settingsOpen} onImage={onInsertImage}/> :
      <div className={activity.form}>
        <label>학생에게 보여 줄 안내<textarea aria-label="문제 내용" rows={2} maxLength={10000} value={block.prompt} onChange={e => update({...block,prompt:e.target.value})}/></label>
        {settingsOpen && <p>{block.padStarter === undefined ? "학생이 제출하면 학습 현황에 확인 대기로 표시됩니다. 교사가 확인하면 완료됩니다." : "학생이 글을 작성해 제출하면 바로 완료됩니다."}</p>}
        {block.padStarter !== undefined && <label>연습장 처음 글<textarea rows={8} maxLength={4000} value={block.padStarter} onChange={e => update({...block,padStarter:e.target.value})}/></label>}
        {settingsOpen && <QuestionImageField label="문제 이미지" image={block.promptImage} resources={unit.resources} onUpload={() => onInsertImage({blockId:block.id})} onChange={image => update(setQuestionImage(block,image))}/>}
      </div>}</>;
  }
  return <aside aria-label="문제와 실습 편집" ref={pane} className={`${styles.pane} ${styles.editorPane} ${activity.workbench}`}>
    <div className={activity.header}><strong>실습 문제</strong>
      {kindsAvailable && <div className={activity.kinds} role="group" aria-label="실습 유형">
        {([["code","코드 문제"],["choice","퀴즈 문제"],["pad","자유 연습장"],["follow","따라 만들기"]] as const).map(([kind,label]) =>
          <button type="button" key={kind} aria-pressed={picking ? kind === "follow" : !!active && activityKind(active) === kind} onClick={() => chooseActivity(kind)}>{label}</button>)}
      </div>}
      <button className={activity.settings} type="button" aria-expanded={settingsOpen} aria-label="실습 상세 설정" title="실습 상세 설정"
        onClick={() => { setPicking(false); setSettingsOpen(value => !value); }}><SlidersHorizontal size={17}/></button>
    </div>
    <div aria-label="문제와 실습 내용" role="region" tabIndex={0} data-activity-fields className={styles.editorScroll}>
      {(settingsOpen || !active && !kindsAvailable) && <LessonExerciseAdd kind={unit.settings?.lessonType} onAdd={add}/>}
      {picker}
      {!picking && <>
        {!exercises.length && <p>문제를 추가하면 이곳에서 작성할 수 있습니다.</p>}
        <LessonExerciseTabs omitSingleTab keepMounted={false} blocks={exercises} selectedId={selectedId} onSelect={setSelectedId}>{renderExercise}</LessonExerciseTabs>
      </>}
    </div>
  </aside>;
}
