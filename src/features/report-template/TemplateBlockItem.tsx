import { ArrowDown, ArrowUp, ChevronDown } from "lucide-react";
import { reportBlockTypeInfo, reportLimits } from "../../entities/report-template/config";
import type { ReportTemplateSection } from "../../entities/report-template/models";
import type { ReportBlockField } from "../../entities/report-template/lib/schema-validation";
import { IconButton } from "../../shared/ui/IconButton";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { BlockField, BlockSettingsFields, describeBlockSettings } from "./BlockSettingsFields";
import styles from "./TemplateBlockItem.module.css";

export const moveButtonId = (key: string, direction: "up" | "down") => `report-block-${key}-${direction}`;

type Props = {
  section: ReportTemplateSection;
  index: number;
  total: number;
  open: boolean;
  readOnly: boolean;
  errors: Partial<Record<ReportBlockField, string>>;
  onToggle: () => void;
  onChange?: (section: ReportTemplateSection) => void;
  onMove?: (direction: "up" | "down") => void;
  onRemove?: () => void;
};

export function TemplateBlockItem({ section, index, total, open, readOnly, errors, onToggle, onChange, onMove, onRemove }: Props) {
  const typeName = section.type ? reportBlockTypeInfo[section.type].label : "알 수 없는 블록";
  const name = section.label.trim() || typeName;
  const summary = describeBlockSettings(section);
  const hasError = Object.keys(errors).length > 0;
  const panelId = `report-block-${section.key}-panel`;
  const update = (next: Partial<ReportTemplateSection>) => onChange?.({ ...section, ...next });
  return <li className={styles.item} data-open={open || undefined} data-invalid={hasError || undefined}>
    <div className={styles.row}>
      <span className={styles.order} aria-hidden="true">{index + 1}</span>
      <div className={styles.title}>
        <strong>{name}</strong>
        {(name !== typeName || summary) && <span className={styles.meta}>
          {name !== typeName && <span>{typeName}</span>}
          {summary && <span>{summary}</span>}
        </span>}
      </div>
      <div className={styles.badges}>
        {hasError && <StatusBadge status="확인 필요" />}
        {section.required && <StatusBadge status="필수" tone="neutral" />}
        {!section.parentVisible && <StatusBadge status="보호자 비공개" tone="neutral" />}
      </div>
      <div className={styles.actions}>
        {!readOnly && <>
          <IconButton id={moveButtonId(section.key, "up")} label={`${name} 블록 위로 옮기기`} disabled={index === 0} onClick={() => onMove?.("up")}><ArrowUp aria-hidden="true" size={17} /></IconButton>
          <IconButton id={moveButtonId(section.key, "down")} label={`${name} 블록 아래로 옮기기`} disabled={index === total - 1} onClick={() => onMove?.("down")}><ArrowDown aria-hidden="true" size={17} /></IconButton>
        </>}
        <IconButton className={styles.toggle} aria-expanded={open} aria-controls={panelId} label={`${name} 블록 ${readOnly ? "내용" : "설정"} ${open ? "접기" : "펼치기"}`} onClick={onToggle}><ChevronDown aria-hidden="true" size={17} /></IconButton>
      </div>
    </div>
    {open && <div className={styles.panel} id={panelId}>
      {!section.type ? <p className={styles.unknown}>이 블록은 앱을 새로 고친 뒤 볼 수 있어요. 저장해도 내용은 그대로 남아요.</p>
        : readOnly ? <dl className={styles.readOnly}>
          <div><dt>도움말</dt><dd>{section.help || "없음"}</dd></div>
          <div><dt>작성</dt><dd>{section.required ? "필수" : "선택"}</dd></div>
          <div><dt>보호자 화면</dt><dd>{section.parentVisible ? "보여 줘요" : "보여 주지 않아요"}</dd></div>
          {summary && <div><dt>설정</dt><dd>{summary}</dd></div>}
        </dl>
        : <>
          <BlockField blockKey={section.key} field="label" label="라벨" required error={errors.label} hint="강사와 보호자 화면에 블록 제목으로 보여요.">
            {(aria) => <input {...aria} type="text" required maxLength={reportLimits.label} value={section.label} onChange={(event) => update({ label: event.target.value })} />}
          </BlockField>
          <BlockField blockKey={section.key} field="help" label="도움말" error={errors.help} hint="강사가 작성할 때 블록 아래에 보여요. 보호자에게는 보이지 않아요.">
            {(aria) => <textarea {...aria} rows={2} maxLength={reportLimits.help} value={section.help} onChange={(event) => update({ help: event.target.value })} />}
          </BlockField>
          <div className={styles.flags}>
            <label className={styles.check}><input type="checkbox" checked={section.required} onChange={(event) => update({ required: event.target.checked })} />반드시 작성해요</label>
            <label className={styles.check}><input type="checkbox" checked={section.parentVisible} disabled={section.type === "INTERNAL_NOTE"} onChange={(event) => update({ parentVisible: event.target.checked })} />보호자 화면에 보여 줘요</label>
          </div>
          {section.type === "INTERNAL_NOTE" && <p className={styles.note}>내부 메모는 보호자 화면에 보여 줄 수 없어요.</p>}
          <BlockSettingsFields section={section} errors={errors} onChange={(config) => update({ config })} />
          {errors.block && <p className={styles.error}>{errors.block}</p>}
        </>}
      {!readOnly && <div className={styles.footer}>
        <button className="ghost-button" type="button" disabled={total <= 1} onClick={onRemove}>블록 빼기</button>
        {total <= 1 && <span className={styles.note}>템플릿에는 블록이 하나 이상 있어야 해요.</span>}
      </div>}
    </div>}
  </li>;
}
