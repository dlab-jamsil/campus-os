import type { PortalReportAccess, ReportScope } from "../../../entities/portal-report/models";
import { ReportEvidence } from "../ReportEvidence";
import { Plus, Trash2 } from "lucide-react";
import { reportItemLimit, reportItemTextLimit } from "../../../entities/portal-report/block-content";
import type { ImprovementItem, StrengthItem } from "../../../entities/portal-report/block-models";
import { SelectControl, TextareaControl } from "../../../shared/ui/FormControls";
import { BlockField, lengthCount } from "./BlockField";
import { IconButton } from "../../../shared/ui/IconButton";
import type { BlockInputProps } from "./block-input-types";
import styles from "./ReportBlockInputs.module.css";

export type NoteEvidence = { scope: ReportScope; load: PortalReportAccess["learningEvidence"] };
type Props = (BlockInputProps<"STRENGTHS"> | BlockInputProps<"IMPROVEMENTS">) & { evidence?: NoteEvidence };

/** 잘한 점 / 보완할 점. Each row may point to one of the report's fixed goals; improvements need a remedy. */
export function NoteListBlock(props: Props) {
  const { block, section, document, label, disabled, field } = props;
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
          {document.goals.length > 0 ? <BlockField label="관련 목표" path={`items[${i}].goalKey`} field={field}><SelectControl aria-label={`${place} 관련 목표`} value={item.goalKey ?? ""} disabled={disabled} {...field.attrs(`items[${i}].goalKey`)} onChange={event => patch(i, { goalKey: event.target.value || null })}><option value="">목표 선택 안 함</option>{document.goals.map(goal => <option key={goal.goalKey} value={goal.goalKey}>{goal.title}</option>)}</SelectControl></BlockField> : <span />}
          <IconButton label={`${place} 삭제`} disabled={disabled} onClick={() => write(items.filter((_, index) => index !== i))}><Trash2 aria-hidden="true" size={16} /></IconButton>
        </div>
        {"issue" in item
          ? <><BlockField label="보완할 점" path={`items[${i}].issue`} field={field} count={lengthCount(item.issue, reportItemTextLimit)}><TextareaControl aria-label={`${place} 보완할 점`} rows={2} value={item.issue} disabled={disabled} {...field.attrs(`items[${i}].issue`)} onChange={event => patch(i, { issue: event.target.value })} /></BlockField>
            <BlockField label="지도 방법" path={`items[${i}].remedy`} field={field} count={lengthCount(item.remedy, reportItemTextLimit)}><TextareaControl aria-label={`${place} 지도 방법`} rows={2} value={item.remedy} disabled={disabled} {...field.attrs(`items[${i}].remedy`)} onChange={event => patch(i, { remedy: event.target.value })} /></BlockField></>
          : <BlockField label="내용" path={`items[${i}].text`} field={field} count={lengthCount(item.text, reportItemTextLimit)}><TextareaControl aria-label={`${place} 내용`} rows={2} value={item.text} disabled={disabled} {...field.attrs(`items[${i}].text`)} onChange={event => patch(i, { text: event.target.value })} /></BlockField>}
        {props.evidence && <ReportEvidence {...props.evidence} label={place} text={"issue" in item ? item.issue : item.text} limit={reportItemTextLimit}
          disabled={disabled} onChange={text => patch(i, "issue" in item ? { issue: text } : { text })} />}
      </li>;
    })}</ol>}
    <div className={styles.row}><button type="button" className="ghost-button" disabled={disabled || items.length >= max} onClick={add}><Plus aria-hidden="true" size={16} />{label} 추가</button><span className={styles.meta}>{items.length}/{max}개</span></div>
  </>;
}
