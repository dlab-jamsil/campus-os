import { useId, useRef, useState, type FormEvent } from "react";
import { DraftCancelButton, DraftModal } from "../../shared/ui/DraftModal";
import { editSlot, rubricFromSlots, settleSlots, slotsFromRubric, type GoalDraft, type RubricSlot } from "./goal-draft";
import styles from "./CustomGoalModal.module.css";

type Content = Pick<GoalDraft, "title" | "description" | "rubric">;

/** 직접 추가한 목표의 제목·설명·채점 단계. 저장은 화면의 저장 버튼에서 계획 전체로 한다. */
export function CustomGoalModal({ initial, onClose, onSubmit }: {
  initial?: Content;
  onClose: () => void;
  onSubmit: (content: Content) => void;
}) {
  const id = useId();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  // 자리별 입력을 기억해 단계 수를 왕복해도 직접 입력한 이름과 설명이 남는다.
  const [levels, setLevels] = useState(initial?.rubric.length ?? 4);
  const [slots, setSlots] = useState<RubricSlot[]>(() => slotsFromRubric(initial?.rubric ?? []));
  const rubric = rubricFromSlots(slots, levels);
  const [errors, setErrors] = useState<{ title?: string; labels?: number[] }>({});
  const titleRef = useRef<HTMLInputElement>(null);
  const updateLevel = (index: number, patch: Partial<RubricSlot>) => {
    setSlots(current => editSlot(current, index, patch));
    setErrors(current => ({ ...current, labels: current.labels?.filter(item => item !== index) }));
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const labels = rubric.flatMap((row, i) => row.label.trim() ? [] : [i]);
    const next = { title: title.trim() ? undefined : "목표 제목을 입력해 주세요.", labels };
    setErrors(next);
    // 모달 제목에 레이블이 가리지 않도록 오류 입력을 가운데로 스크롤한다.
    const invalid = next.title ? titleRef.current : labels.length ? document.getElementById(`${id}-label-${labels[0]}`) : null;
    if (invalid) { invalid.focus({ preventScroll: true }); invalid.scrollIntoView({ block: "center" }); return; }
    onSubmit({ title: title.trim(), description: description.trim(), rubric: rubric.map(row => ({ ...row, label: row.label.trim(), descriptor: row.descriptor.trim() })) });
  };
  return <DraftModal draft={{ title, description, rubric }} onClose={onClose} title={initial ? "직접 추가한 목표 수정" : "목표 직접 추가"} className={styles.modal}>
    <form className={styles.form} onSubmit={submit} noValidate>
      <div className={styles.field}>
        <label htmlFor={`${id}-title`}>목표<span aria-hidden="true"> *</span></label>
        <input ref={titleRef} id={`${id}-title`} type="text" required maxLength={150} value={title} autoFocus
          placeholder="예: 친구 앞에서 작품을 설명한다"
          aria-invalid={errors.title ? true : undefined} aria-describedby={errors.title ? `${id}-title-error` : undefined}
          onChange={event => { setTitle(event.target.value); setErrors(current => ({ ...current, title: undefined })); }} />
        {errors.title && <p className={styles.error} id={`${id}-title-error`}>{errors.title}</p>}
      </div>
      <div className={styles.field}>
        <label htmlFor={`${id}-description`}>설명</label>
        <textarea id={`${id}-description`} rows={2} maxLength={1000} value={description} onChange={event => setDescription(event.target.value)} />
      </div>
      <fieldset className={styles.levels}>
        <legend>채점 단계</legend>
        <label className={styles.count}>단계 수
          <select value={levels} onChange={event => { setSlots(settleSlots); setLevels(Number(event.target.value)); setErrors(current => ({ ...current, labels: [] })); }}>
            {[2, 3, 4, 5].map(count => <option key={count} value={count}>{count}단계</option>)}
          </select>
        </label>
        <p className={styles.note}>1단계가 가장 낮고 숫자가 클수록 목표에 더 가까워요.</p>
        <ol>{rubric.map((row, i) => {
          const invalid = errors.labels?.includes(i);
          return <li key={row.level}>
            <span className={styles.level} aria-hidden="true">{row.level}</span>
            <input id={`${id}-label-${i}`} aria-label={`${row.level}단계 이름`} required maxLength={40} value={row.label}
              aria-invalid={invalid ? true : undefined} onChange={event => updateLevel(i, { label: event.target.value })} />
            <input aria-label={`${row.level}단계 설명`} maxLength={500} value={row.descriptor} placeholder="이 단계에서 할 수 있는 일"
              onChange={event => updateLevel(i, { descriptor: event.target.value })} />
          </li>;
        })}</ol>
        {errors.labels?.length ? <p className={styles.error} role="alert">단계 이름을 모두 입력해 주세요.</p> : null}
      </fieldset>
      <div className={styles.actions}>
        <DraftCancelButton />
        <button className="primary-button" type="submit">{initial ? "목표 바꾸기" : "목표에 넣기"}</button>
      </div>
    </form>
  </DraftModal>;
}
