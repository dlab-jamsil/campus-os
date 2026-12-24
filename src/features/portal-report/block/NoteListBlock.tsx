import { Plus, Trash2 } from "lucide-react";
import { reportItemLimit } from "../../../entities/portal-report/block-content";
import type { ImprovementItem, StrengthItem } from "../../../entities/portal-report/block-models";
import { FormField, SelectControl, TextareaControl } from "../../../shared/ui/FormControls";
import { IconButton } from "../../../shared/ui/IconButton";
import type { BlockInputProps } from "./block-input-types";
import styles from "./ReportBlockInputs.module.css";

type Props = BlockInputProps<"STRENGTHS"> | BlockInputProps<"IMPROVEMENTS">;

/** 잘한 점 / 보완할 점. Each row may point to one of the report's fixed goals; improvements need a remedy. */
export function NoteListBlock(props: Props) {
  const { block, section, document, label, disabled, invalid } = props;
  const improvement = block.type === "IMPROVEMENTS";
  const items: Array<StrengthItem | ImprovementItem> = block.value.items;
  const max = Math.min(section?.config.max ?? reportItemLimit, reportItemLimit), min = section?.config.min ?? 0;
  const write = (next: Array<StrengthItem | ImprovementItem>) => (props.onChange as (value: { items: typeof next }) => void)({ items: next });
  const patch = (index: number, next: Partial<StrengthItem & ImprovementItem>) => write(items.map((item, i) => i === index ? { ...item, ...next } : item));
  const add = () => write([...items, improvement ? { goalKey: null, issue: "", remedy: "" } : { goalKey: null, text: "" }]);
  return <>
    <p className={styles.meta}>{min > 0 ? `${min}개 이상, ` : ""}최대 {max}개까지 적을 수 있어요.{improvement ? " 보완할 점마다 지도 방법을 함께 적어요." : ""}</p>
    {items.length > 0 && <ol className={styles.items}>{items.map((item, i) => {
      const place = `${label} ${i + 1}번`;
      return <li key={i} className={styles.item}>
        <div className={styles.itemHead}>
          <strong>{i + 1}</strong>
          {document.goals.length > 0 ? <FormField label={`${place} 관련 목표`}><SelectControl value={item.goalKey ?? ""} disabled={disabled} aria-invalid={invalid(`items[${i}].goalKey`) || undefined} onChange={event => patch(i, { goalKey: event.target.value || null })}><option value="">목표 선택 안 함</option>{document.goals.map(goal => <option key={goal.goalKey} value={goal.goalKey}>{goal.title}</option>)}</SelectControl></FormField> : <span />}
          <IconButton label={`${place} 삭제`} disabled={disabled} onClick={() => write(items.filter((_, index) => index !== i))}><Trash2 aria-hidden="true" size={16} /></IconButton>
        </div>
        {"issue" in item
          ? <><FormField label={`${place} 보완할 점`}><TextareaControl rows={2} value={item.issue} disabled={disabled} aria-invalid={invalid(`items[${i}].issue`) || undefined} onChange={event => patch(i, { issue: event.target.value })} /></FormField>
            <FormField label={`${place} 지도 방법`}><TextareaControl rows={2} value={item.remedy} disabled={disabled} aria-invalid={invalid(`items[${i}].remedy`) || undefined} onChange={event => patch(i, { remedy: event.target.value })} /></FormField></>
          : <FormField label={`${place} 내용`}><TextareaControl rows={2} value={item.text} disabled={disabled} aria-invalid={invalid(`items[${i}].text`) || undefined} onChange={event => patch(i, { text: event.target.value })} /></FormField>}
      </li>;
    })}</ol>}
    <div className={styles.row}><button type="button" className="ghost-button" disabled={disabled || items.length >= max} onClick={add}><Plus aria-hidden="true" size={16} />{label} 추가</button><span className={styles.meta}>{items.length}/{max}개</span></div>
  </>;
}
