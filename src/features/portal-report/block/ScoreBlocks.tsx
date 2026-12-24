import type { ReactNode } from "react";
import { reportItemTextLimit } from "../../../entities/portal-report/block-content";
import type { ReportAuto, ReportRubricLevel } from "../../../entities/portal-report/block-models";
import { reportMetricLabels } from "../../../entities/report-template/config";
import { SelectControl, TextareaControl, TextInput } from "../../../shared/ui/FormControls";
import type { BlockInputProps, FieldFeedback } from "./block-input-types";
import { BlockField, lengthCount } from "./BlockField";
import inputStyles from "./ReportBlockInputs.module.css";
import styles from "./ScoreBlocks.module.css";

type Scale = { kind: "rubric"; rubric: ReportRubricLevel[]; levels: number } | { kind: "number"; max: number; unit: string };
type Item = { value: number | null; reason: string; auto: ReportAuto | null };
type RowProps = { title: string; description?: string; scale: Scale; item: Item; path: string; disabled: boolean; field: FieldFeedback; onChange: (patch: Partial<Item>) => void; children?: ReactNode };

const levelText = (scale: Scale, value: number) => scale.kind === "rubric" ? `${value}단계${scale.rubric.find(level => level.level === value)?.label ? ` · ${scale.rubric.find(level => level.level === value)?.label}` : ""}` : `${value}${scale.unit}`;

/** One scored row: server suggestion with its evidence, the instructor's confirmed value and, when they differ, a reason. */
function ScoreItemRow({ title, description, scale, item, path, disabled, field, onChange, children }: RowProps) {
  const differs = item.auto !== null && item.value !== null && item.value !== item.auto.value;
  const descriptor = scale.kind === "rubric" && item.value !== null ? scale.rubric.find(level => level.level === item.value)?.descriptor : "";
  const parse = (raw: string) => raw === "" ? null : Math.max(0, Math.min(scale.kind === "number" ? scale.max : 5, Math.trunc(Number(raw))));
  return <li className={styles.row}>
    <div className={styles.title}><strong>{title}</strong>{description && <p>{description}</p>}</div>
    <div className={styles.auto} data-empty={!item.auto || undefined}>
      <span className={styles.caption}>자동 제안값</span>
      {item.auto ? <><strong>{levelText(scale, item.auto.value)}</strong>{item.auto.basis.map((basis, i) => <small key={i}>{basis}</small>)}</> : <small>계산할 자료가 없어요. 직접 정해 주세요.</small>}
    </div>
    <div className={styles.confirm}>
      {scale.kind === "rubric"
        ? <BlockField label="확정 단계" path={`${path}.value`} field={field} count={descriptor && <p className={inputStyles.descriptor}>{descriptor}</p>}><SelectControl aria-label={`${title} 확정 단계`} value={item.value ?? ""} disabled={disabled} {...field.attrs(`${path}.value`)} onChange={event => onChange({ value: parse(event.target.value) })}><option value="">아직 정하지 않음</option>{Array.from({ length: scale.levels }, (_, i) => i + 1).map(level => <option key={level} value={level}>{levelText(scale, level)}</option>)}</SelectControl></BlockField>
        : <BlockField label={`확정값(${scale.unit})`} path={`${path}.value`} field={field}><TextInput aria-label={`${title} 확정값(${scale.unit})`} type="number" inputMode="numeric" min={0} max={scale.max} value={item.value ?? ""} disabled={disabled} {...field.attrs(`${path}.value`)} onChange={event => onChange({ value: parse(event.target.value) })} /></BlockField>}
      {item.auto && item.value !== item.auto.value && <button type="button" className="ghost-button" disabled={disabled} onClick={() => onChange({ value: item.auto!.value, reason: "" })}>제안값 사용</button>}
    </div>
    {(differs || item.reason) && <BlockField label="제안값과 다른 이유" path={`${path}.reason`} field={field} className={styles.wide}><TextInput aria-label={`${title} 제안값과 다른 이유`} value={item.reason} maxLength={500} disabled={disabled} {...field.attrs(`${path}.reason`)} placeholder="예: 과제를 직접 확인했어요." onChange={event => onChange({ reason: event.target.value })} /></BlockField>}
    {children}
  </li>;
}

const ratePercent = (rate: number | null) => rate === null ? null : Math.round(rate * 100);

export function GoalScoresBlock({ block, onChange, section, document, disabled, field }: BlockInputProps<"GOAL_SCORES">) {
  const rubric = section?.config.scale !== "PERCENT", attainment = block.value.attainment;
  const patch = (index: number, next: Partial<(typeof block.value.items)[number]>) => onChange({ ...block.value, items: block.value.items.map((item, i) => i === index ? { ...item, ...next } : item) });
  if (!block.value.items.length) return <p className={styles.meta}>확정된 학기 학습 목표가 없어 채점할 항목이 없어요.</p>;
  return <>
    <p className={styles.meta}>{rubric ? `단계로 채점해요. ${section?.config.passLevel ?? "-"}단계 이상이면 목표에 도달한 것으로 봐요.` : "0~100점으로 채점해요."} 보호자에게는 확정값만 보여요.</p>
    {attainment && <p className={styles.summary}>저장한 값 기준 도달률 {ratePercent(attainment.rate) === null ? `계산 전 · ${attainment.scoredGoals}/${attainment.totalGoals}개 채점` : `${ratePercent(attainment.rate)}%`}{attainment.scale === "RUBRIC" && attainment.rate !== null && attainment.passedGoals !== null ? ` · 도달 ${attainment.passedGoals}/${attainment.totalGoals}개` : ""}</p>}
    <ul className={styles.rows}>{block.value.items.map((item, i) => {
      const goal = document.goals.find(entry => entry.goalKey === item.goalKey);
      const scale: Scale = rubric ? { kind: "rubric", rubric: goal?.rubric ?? [], levels: goal?.levels ?? 5 } : { kind: "number", max: 100, unit: "점" };
      return <ScoreItemRow key={item.goalKey} title={goal?.title ?? item.goalKey} description={goal?.description} scale={scale} item={item} path={`items[${i}]`} disabled={disabled} field={field} onChange={next => patch(i, next)}>
        <BlockField label="한마디" path={`items[${i}].comment`} field={field} className={styles.wide} count={lengthCount(item.comment, reportItemTextLimit)}><TextareaControl aria-label={`${goal?.title ?? item.goalKey} 한마디`} rows={2} value={item.comment} disabled={disabled} {...field.attrs(`items[${i}].comment`)} onChange={event => patch(i, { comment: event.target.value })} /></BlockField>
      </ScoreItemRow>;
    })}</ul>
  </>;
}

export function MetricsBlock({ block, onChange, disabled, field }: BlockInputProps<"METRICS">) {
  const patch = (index: number, next: Partial<(typeof block.value.items)[number]>) => onChange({ items: block.value.items.map((item, i) => i === index ? { ...item, ...next } : item) });
  return <>
    <p className={styles.meta}>집계 기간의 자료로 계산한 제안값이에요. 보호자에게는 확정값만 보여요.</p>
    <ul className={styles.rows}>{block.value.items.map((item, i) => <ScoreItemRow key={item.metric} title={reportMetricLabels[item.metric]} scale={item.metric === "WORK_COUNT" ? { kind: "number", max: 1000, unit: "개" } : { kind: "number", max: 100, unit: "%" }} item={item} path={`items[${i}]`} disabled={disabled} field={field} onChange={next => patch(i, next)} />)}</ul>
  </>;
}
