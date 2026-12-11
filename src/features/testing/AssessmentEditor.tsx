import { useState, type ReactNode } from "react";
import { AlertCircle, ChevronLeft, ListChecks, Plus, Trash2, UserPlus } from "lucide-react";
import type { CourseDefinition } from "../../entities/models";
import type { AssessmentDraftInput, AssessmentQuestion } from "../../entities/testing/assessment-models";
import { IconButton } from "../../shared/ui/IconButton";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import { AssessmentQuestionEditor, defaultQuestion, questionIssues, questionTypeLabels } from "./AssessmentQuestionEditor";
import styles from "./AssessmentEditor.module.css";

type Stage = { id: string; courseId: string; label: string };
type Props = {
  draft: AssessmentDraftInput;
  statusLabel: string;
  courses: CourseDefinition[];
  stages: Stage[];
  dirty: boolean;
  isPending: boolean;
  notice?: ReactNode;
  canAssign: boolean;
  canPublish: boolean;
  canDeactivate: boolean;
  onChange: (next: AssessmentDraftInput) => void;
  onBack: () => void;
  onSave: () => void;
  onPublish: () => void;
  onAssign: () => void;
  onDeactivate: () => void;
};

type Section = { kind: "question"; index: number } | { kind: "bands" };

/** 교안 편집기처럼 상단 작업 줄, 문항 목차, 선택한 문항 편집 영역으로 나눈 진단 테스트 편집기. */
export function AssessmentEditor({ draft, statusLabel, courses, stages, dirty, isPending, notice, canAssign, canPublish, canDeactivate, onChange, onBack, onSave, onPublish, onAssign, onDeactivate }: Props) {
  const confirm = useConfirmation();
  const [section, setSection] = useState<Section>({ kind: "question", index: 0 });
  const [preview, setPreview] = useState(false);
  const [descriptionOpen, setDescriptionOpen] = useState(Boolean(draft.description));
  const questions = draft.questions;
  const activeIndex = section.kind === "question" ? Math.min(section.index, questions.length - 1) : -1;
  const totalPoints = questions.reduce((sum, question) => sum + (Number.isFinite(question.points) ? question.points : 0), 0);
  const incomplete = questions.map((question, index) => ({ index, issues: questionIssues(question) })).filter((item) => item.issues.length > 0);
  const basicsMissing = [!draft.title.trim() && "테스트명", !draft.courseId && "과정", !(draft.durationMinutes > 0) && "권장 시간"].filter(Boolean) as string[];
  const bandsMissing = draft.bands.some((band) => !band.recommendedStageId);
  const blockers = [
    ...basicsMissing.map((field) => `${field}을(를) 입력해 주세요.`),
    ...(incomplete.length ? [`${incomplete.map((item) => `문항 ${item.index + 1}`).join(", ")}을(를) 확인해 주세요.`] : []),
    ...(bandsMissing ? ["추천 수업이 비어 있는 점수대가 있습니다."] : []),
  ];
  const courseStages = stages.filter((stage) => stage.courseId === draft.courseId);
  const reorder = (items: AssessmentQuestion[]) => items.map((item, index) => ({ ...item, order: index + 1 }));
  const setQuestions = (items: AssessmentQuestion[], focus?: number) => {
    onChange({ ...draft, questions: reorder(items) });
    if (focus !== undefined) setSection({ kind: "question", index: focus });
  };
  const updateQuestion = (index: number, next: Partial<AssessmentQuestion>) => setQuestions(questions.map((question, itemIndex) => itemIndex === index ? { ...question, ...next } : question));
  const move = (index: number, direction: -1 | 1) => {
    const target = index + direction; if (target < 0 || target >= questions.length) return;
    const items = [...questions]; [items[index], items[target]] = [items[target], items[index]];
    setQuestions(items, target);
  };
  const remove = async (index: number) => {
    if (!await confirm({ title: `문항 ${index + 1}을 삭제할까요?`, description: "저장하기 전까지는 읽기로 돌아가며 변경을 버리면 되돌릴 수 있어요.", confirmLabel: "문항 삭제" })) return;
    setQuestions(questions.filter((_, itemIndex) => itemIndex !== index), Math.max(0, index - 1));
  };

  return <section className={styles.editor}>
    <header className={styles.toolbar}>
      <button className={["ghost-button", styles.back].join(" ")} onClick={onBack} type="button"><ChevronLeft aria-hidden="true" size={16} /> 읽기로 돌아가기</button>
      <div className={styles.titleBlock}>
        <h2>{draft.title || "제목 없는 진단 테스트"}</h2>
        <p>{statusLabel} · {questions.length}문항 · 총 {totalPoints}점 · {draft.durationMinutes || 0}분{dirty && <strong> · 저장하지 않은 변경</strong>}</p>
      </div>
      <div className={styles.actions}>
        {canAssign && <button className="ghost-button" disabled={isPending} onClick={onAssign} type="button"><UserPlus aria-hidden="true" size={15} /> 학생 배정</button>}
        {canPublish && <button className="ghost-button" disabled={dirty || isPending} onClick={onPublish} title={dirty ? "초안을 먼저 저장해 주세요." : undefined} type="button">게시</button>}
        <button className="primary-button" disabled={blockers.length > 0 || isPending || !dirty} onClick={onSave} type="button">초안 저장</button>
      </div>
    </header>
    {notice}
    {dirty && blockers.length > 0 && <div className={styles.blockers} role="status"><AlertCircle aria-hidden="true" size={16} /><span>저장하려면: {blockers.join(" ")}</span></div>}

    <section aria-label="기본 정보" className={styles.basics}>
      <label className={styles.titleField}><span>테스트명</span><input onChange={(event) => onChange({ ...draft, title: event.target.value })} value={draft.title} /></label>
      <label><span>과정</span><select onChange={(event) => onChange({ ...draft, courseId: event.target.value })} value={draft.courseId}><option value="">과정 선택</option>{courses.filter((course) => course.status !== "사용 안 함" || course.id === draft.courseId).map((course) => <option key={course.id} value={course.id}>{course.name}</option>)}</select></label>
      <label><span>대상 단계</span><select onChange={(event) => onChange({ ...draft, targetStageId: event.target.value || null })} value={draft.targetStageId ?? ""}><option value="">단계 미지정</option>{courseStages.map((stage) => <option key={stage.id} value={stage.id}>{stage.label}</option>)}</select></label>
      <label className={styles.duration}><span>권장 시간(분)</span><input min={1} onChange={(event) => onChange({ ...draft, durationMinutes: Number(event.target.value) })} type="number" value={draft.durationMinutes} /></label>
      <button aria-controls="assessment-description" aria-expanded={descriptionOpen} className={["ghost-button", styles.toolButton].join(" ")} onClick={() => setDescriptionOpen(!descriptionOpen)} type="button">{descriptionOpen ? "설명 접기" : draft.description ? "설명 보기" : "설명 추가"}</button>
      <label className={styles.description} hidden={!descriptionOpen} id="assessment-description"><span>테스트 설명</span><textarea onChange={(event) => onChange({ ...draft, description: event.target.value || null })} rows={3} value={draft.description ?? ""} /></label>
    </section>

    <div className={styles.workspace}>
      <nav aria-label="문항 목차" className={styles.toc}>
        <ol>
          {questions.map((question, index) => {
            const issues = questionIssues(question);
            return <li key={`${question.id ?? "new"}-${index}`}>
              <button className="selected-row" aria-current={activeIndex === index ? "step" : undefined} data-incomplete={issues.length > 0} onClick={() => setSection({ kind: "question", index })} type="button">
                <span className={styles.tocNumber}>{index + 1}</span>
                <span className={styles.tocText}><strong>{question.prompt.trim() || "문제 미입력"}</strong><small>{questionTypeLabels[question.type]} · {question.points}점{issues.length > 0 ? " · 확인 필요" : ""}</small></span>
              </button>
            </li>;
          })}
        </ol>
        <button className={["ghost-button", styles.addQuestion].join(" ")} onClick={() => setQuestions([...questions, defaultQuestion(questions.length + 1)], questions.length)} type="button"><Plus aria-hidden="true" size={15} /> 문항 추가</button>
        <button aria-current={section.kind === "bands" ? "step" : undefined} className={[styles.bandsLink, "selected-row"].join(" ")} data-incomplete={bandsMissing} onClick={() => setSection({ kind: "bands" })} type="button"><ListChecks aria-hidden="true" size={16} /> 점수대별 추천 수업 <span>{draft.bands.length}</span></button>
      </nav>

      <div className={styles.content}>
        {section.kind === "question" && questions[activeIndex] && <AssessmentQuestionEditor
          index={activeIndex} key={activeIndex} onChange={(next) => updateQuestion(activeIndex, next)} onDelete={() => void remove(activeIndex)}
          onDuplicate={() => setQuestions([...questions.slice(0, activeIndex + 1), { ...questions[activeIndex], id: null, options: questions[activeIndex].options.map((option) => ({ ...option, id: null })) }, ...questions.slice(activeIndex + 1)], activeIndex + 1)}
          onMove={(direction) => move(activeIndex, direction)} onTogglePreview={() => setPreview(!preview)} preview={preview} question={questions[activeIndex]} total={questions.length} />}
        {section.kind === "bands" && <section aria-labelledby="assessment-bands-title" className={styles.bands}>
          <header className={styles.questionHeader}><h3 id="assessment-bands-title">점수대별 추천 수업</h3>
            <button className={["ghost-button", styles.toolButton].join(" ")} disabled={stages.length === 0} onClick={() => { const stage = courseStages[0] ?? stages[0]; if (stage) onChange({ ...draft, bands: [...draft.bands, { id: null, minimumPercentage: 0, recommendedStageId: stage.id }] }); }} type="button"><Plus aria-hidden="true" size={15} /> 점수대 추가</button>
          </header>
          <p className={styles.help}>학생의 정답률이 기준 이상이면 해당 수업을 추천합니다. 높은 기준부터 차례로 확인합니다.</p>
          {draft.bands.length === 0 && <div className="empty-state">추천 점수대가 없습니다.</div>}
          {[...draft.bands.keys()].sort((left, right) => draft.bands[right].minimumPercentage - draft.bands[left].minimumPercentage).map((index) => { const band = draft.bands[index]; return <div className={styles.band} key={`${band.id ?? "new"}-${index}`}>
            <label><span>정답률(%) 이상</span><input max={100} min={0} onChange={(event) => onChange({ ...draft, bands: draft.bands.map((item, itemIndex) => itemIndex === index ? { ...item, minimumPercentage: Number(event.target.value) } : item) })} type="number" value={band.minimumPercentage} /></label>
            <label><span>추천 수업</span><select onChange={(event) => onChange({ ...draft, bands: draft.bands.map((item, itemIndex) => itemIndex === index ? { ...item, recommendedStageId: event.target.value } : item) })} value={band.recommendedStageId}>{courseStages.length === 0 && <option value="">과정의 단계가 없습니다</option>}{courseStages.map((stage) => <option key={stage.id} value={stage.id}>{stage.label}</option>)}</select></label>
            <IconButton label="점수대 삭제" onClick={() => onChange({ ...draft, bands: draft.bands.filter((_, itemIndex) => itemIndex !== index) })}><Trash2 aria-hidden="true" size={16} /></IconButton>
          </div>; })}
        </section>}
      </div>
    </div>

    {canDeactivate && <footer className={styles.danger}><div><strong>테스트 사용 안 함</strong><p>학생에게 더 이상 배정하지 않습니다. 지난 응시 기록은 남습니다.</p></div><button className="ghost-button" disabled={isPending} onClick={onDeactivate} type="button">테스트 사용 안 함</button></footer>}
  </section>;
}
