import { Plus, Trash2 } from "lucide-react";
import { reportAchievementLimit, reportExtraLimit } from "../../../entities/portal-report/block-content";
import type { ReportCandidate } from "../../../entities/portal-report/block-models";
import { reportAchievementKindLabels } from "../../../entities/report-template/config";
import { TextInput } from "../../../shared/ui/FormControls";
import { BlockField } from "./BlockField";
import { IconButton } from "../../../shared/ui/IconButton";
import type { BlockInputProps } from "./block-input-types";
import styles from "./ReportBlockInputs.module.css";

type IdKind = "works" | "certifications" | "contests";
const kinds: Array<{ kind: "WORK" | "CERTIFICATION" | "CONTEST"; field: IdKind; source: "works" | "certifications" | "contests" }> = [
  { kind: "WORK", field: "works", source: "works" }, { kind: "CERTIFICATION", field: "certifications", source: "certifications" }, { kind: "CONTEST", field: "contests", source: "contests" },
];

/** Picks approved works, certifications and contests found in the period, plus free-form achievements. */
export function AchievementsBlock({ block, onChange, section, document, label, disabled, field }: BlockInputProps<"ACHIEVEMENTS">) {
  const allowed = section?.config.allowedKinds ?? ["WORK", "CERTIFICATION", "CONTEST", "EXTRA"];
  const value = block.value;
  const toggle = (field: IdKind, id: string, on: boolean) => onChange({ ...value, [field]: on ? [...value[field], id] : value[field].filter(item => item !== id) });
  const patchExtra = (index: number, next: Partial<(typeof value.extra)[number]>) => onChange({ ...value, extra: value.extra.map((item, i) => i === index ? { ...item, ...next } : item) });
  return <>
    {!document.metrics && <p className={styles.meta}>집계 기간을 정하고 다시 계산하면 기간 안의 성과 후보가 나와요.</p>}
    {kinds.filter(entry => allowed.includes(entry.kind)).map(({ kind, field, source }) => {
      const candidates: ReportCandidate[] = document.metrics?.[source] ?? [];
      const outside = value[field].filter(id => !candidates.some(item => item.id === id));
      const name = reportAchievementKindLabels[kind];
      return <fieldset key={kind} className={styles.group} disabled={disabled}>
        <legend>{name} · {value[field].length}/{reportAchievementLimit}개</legend>
        {candidates.length === 0 && outside.length === 0 && <p className={styles.meta}>집계 기간에 고를 수 있는 항목이 없어요.</p>}
        {candidates.map(item => <label key={item.id} className={styles.check}><input type="checkbox" checked={value[field].includes(item.id)} disabled={!value[field].includes(item.id) && value[field].length >= reportAchievementLimit} onChange={event => toggle(field, item.id, event.target.checked)} /><span>{item.title}<small>{[item.date, item.detail].filter(Boolean).join(" · ")}</small></span></label>)}
        {outside.map(id => <label key={id} className={styles.check}><input type="checkbox" checked onChange={() => toggle(field, id, false)} /><span>집계 기간 밖에서 고른 {name}<small>선택을 풀면 다시 고를 수 없어요.</small></span></label>)}
      </fieldset>;
    })}
    {allowed.includes("EXTRA") && <fieldset className={styles.group} disabled={disabled}>
      <legend>직접 추가 · {value.extra.length}/{reportExtraLimit}개</legend>
      {value.extra.map((item, i) => <div key={i} className={styles.extra}>
        <BlockField label="제목" path={`extra[${i}].title`} field={field}><TextInput aria-label={`${label} 직접 추가 ${i + 1}번 제목`} value={item.title} maxLength={100} {...field.attrs(`extra[${i}].title`)} onChange={event => patchExtra(i, { title: event.target.value })} /></BlockField>
        <BlockField label="설명" path={`extra[${i}].description`} field={field}><TextInput aria-label={`${label} 직접 추가 ${i + 1}번 설명`} value={item.description} maxLength={500} {...field.attrs(`extra[${i}].description`)} onChange={event => patchExtra(i, { description: event.target.value })} /></BlockField>
        <IconButton label={`${label} 직접 추가 ${i + 1}번 삭제`} onClick={() => onChange({ ...value, extra: value.extra.filter((_, index) => index !== i) })}><Trash2 aria-hidden="true" size={16} /></IconButton>
      </div>)}
      <div className={styles.row}><button type="button" className="ghost-button" disabled={value.extra.length >= reportExtraLimit} onClick={() => onChange({ ...value, extra: [...value.extra, { title: "", description: "" }] })}><Plus aria-hidden="true" size={16} />성과 직접 추가</button></div>
    </fieldset>}
  </>;
}
