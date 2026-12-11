import { useId } from "react";
import { CLASS_LOG_PROGRESS_MAX, findProgressOption, progressSuggestionHint, type ProgressOption, type ProgressPlan, type ProgressSuggestion } from "../../entities/class-log/progress-plan";
import styles from "./ClassProgressField.module.css";

export type ProgressPlanState = { status: "loading" } | { status: "error" } | { status: "ready"; plan: ProgressPlan };
const CUSTOM = "custom";
const shortDate = (date: string) => { const [, month, day] = date.split("-"); return month && day ? `${Number(month)}/${Number(day)}` : date; };

type Props = {
  state: ProgressPlanState;
  suggestion: ProgressSuggestion | null;
  value: string;
  custom: boolean;
  /** 저장된 기록을 고치는 중이면 기본값 안내 대신 저장된 진도 안내를 보여 준다. */
  editingSaved: boolean;
  onChange: (value: string, custom: boolean) => void;
  onRetry: () => void;
};

/** 오늘 진도: 반 과정의 교안 순서에서 고르고, 목차에 없으면 직접 입력한다. 저장값은 class-log progress 문자열이다. */
export function ClassProgressField({ state, suggestion, value, custom, editingSaved, onChange, onRetry }: Props) {
  const hintId = useId();
  const options = state.status === "ready" ? state.plan.options : [];
  const textInput = (label: string) => <label>{label}<input aria-describedby={hintId} maxLength={CLASS_LOG_PROGRESS_MAX} required value={value} onChange={event => onChange(event.target.value, true)} placeholder="오늘 진행한 단계와 내용을 적어 주세요" /></label>;
  if (state.status !== "ready" || options.length === 0) return <div className={styles.field}>
    {textInput("오늘 진도")}
    <p className={styles.hint} id={hintId} role={state.status === "error" ? "alert" : undefined}>
      {state.status === "loading" ? "교안 순서를 불러오는 중입니다. 먼저 직접 적어도 됩니다." : state.status === "error" ? "교안 순서를 불러오지 못했습니다. 직접 입력해 저장하거나 다시 불러오세요." : progressSuggestionHint({ kind: "no-lessons" })}
    </p>
    {state.status === "error" && <button className={`ghost-button ${styles.retry}`} onClick={onRetry} type="button">교안 순서 다시 불러오기</button>}
  </div>;
  const selected = custom ? CUSTOM : findProgressOption(options, value)?.key ?? "";
  const groups = options.reduce<Array<{ id: string; title: string; items: ProgressOption[] }>>((list, option) => {
    const group = list.find(item => item.id === option.collectionId);
    if (group) group.items.push(option); else list.push({ id: option.collectionId, title: option.collectionTitle, items: [option] });
    return list;
  }, []);
  const hint = editingSaved ? custom ? "저장된 진도가 교안 목차와 달라 직접 입력으로 표시합니다." : "저장된 진도입니다. 고치려면 다른 챕터를 고르세요." : suggestion ? progressSuggestionHint(suggestion, shortDate) : "";
  return <div className={styles.field}>
    <label>오늘 진도<select aria-describedby={hintId} required value={selected} onChange={event => {
      const key = event.target.value;
      if (key === CUSTOM) onChange(custom ? value : "", true);
      else onChange(options.find(option => option.key === key)?.label ?? "", false);
    }}>
      <option value="" disabled>진도 선택</option>
      {groups.map(group => <optgroup key={group.id} label={group.title}>{group.items.map(option => <option key={option.key} value={option.key}>{option.label}</option>)}</optgroup>)}
      <option value={CUSTOM}>목차에 없음 · 직접 입력</option>
    </select></label>
    {custom && textInput("직접 입력한 진도")}
    <p className={styles.hint} id={hintId}>{hint}</p>
  </div>;
}
