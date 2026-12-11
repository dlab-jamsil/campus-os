import type { CurriculumPoint } from "../../entities/curriculum/models";
import styles from "./EditorFields.module.css";
import { Trash2 } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";

export function TextField({ label, value, onChange, multiline = false, maxLength = 4000, required = false }: { label: string; value: string | null; onChange: (value: string) => void; multiline?: boolean; maxLength?: number; required?: boolean }) {
  return <label className={styles.field}><span>{label}</span>{multiline ? <textarea value={value ?? ""} onChange={e => onChange(e.target.value)} rows={3} maxLength={maxLength} required={required} /> : <input value={value ?? ""} onChange={e => onChange(e.target.value)} maxLength={maxLength} required={required} />}</label>;
}
export function LinesField({ label, value, onChange, max = 40, maxLength = 500 }: { label: string; value: string[] | null; onChange: (value: string[]) => void; max?: number; maxLength?: number }) {
  return <fieldset className={styles.list}><legend>{label}</legend>{(value ?? []).map((line, index) => <div className={styles.row} key={index}><input aria-label={`${label} ${index + 1}`} value={line} maxLength={maxLength} required onChange={e => onChange((value ?? []).map((text, i) => i === index ? e.target.value : text))} /><IconButton label={`${label} ${index + 1} 삭제`} onClick={() => onChange((value ?? []).filter((_, i) => i !== index))}><Trash2 aria-hidden="true" size={16} /></IconButton></div>)}<button className="ghost-button" type="button" disabled={(value?.length ?? 0) >= max} onClick={() => onChange([...(value ?? []), ""])}>{label} 추가</button></fieldset>;
}
export function PointsField({ label, value, onChange }: { label: string; value: CurriculumPoint[] | null; onChange: (value: CurriculumPoint[]) => void }) {
  return <fieldset className={styles.list}><legend>{label}</legend>{(value ?? []).map((pair, index) => <div className={styles.point} key={index}><TextField label={`${label} ${index + 1} 제목`} value={pair[0]} required onChange={text => onChange((value ?? []).map((p, i) => i === index ? [text, p[1]] : p))} /><TextField label={`${label} ${index + 1} 설명`} value={pair[1]} multiline required onChange={text => onChange((value ?? []).map((p, i) => i === index ? [p[0], text] : p))} /><IconButton className={styles.pointRemove} label={`${label} ${index + 1} 삭제`} onClick={() => onChange((value ?? []).filter((_, i) => i !== index))}><Trash2 aria-hidden="true" size={16} /></IconButton></div>)}<button className="ghost-button" type="button" disabled={(value?.length ?? 0) >= 40} onClick={() => onChange([...(value ?? []), ["", ""]])}>{label} 추가</button></fieldset>;
}
