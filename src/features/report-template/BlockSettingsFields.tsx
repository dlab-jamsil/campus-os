import type { ReactNode } from "react";
import { reportAchievementKindLabels, reportLimits, reportMetricLabels } from "../../entities/report-template/config";
import { reportAchievementKinds, reportMetrics, type ReportBlockConfig, type ReportTemplateSection } from "../../entities/report-template/models";
import type { ReportBlockField } from "../../entities/report-template/lib/schema-validation";
import styles from "./BlockSettingsFields.module.css";

export const blockFieldId = (key: string, field: ReportBlockField) => `report-block-${key}-${field}`;

type FieldProps = { blockKey: string; field: ReportBlockField; label: string; error?: string; hint?: string; children: (aria: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => ReactNode; required?: boolean };

/** Label, control and the message under it, linked with aria-describedby. */
export function BlockField({ blockKey, field, label, error, hint, children, required }: FieldProps) {
  const id = blockFieldId(blockKey, field);
  const described = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(" ") || undefined;
  return <div className={styles.field}>
    <label htmlFor={id}>{label}{required && <span aria-hidden="true"> *</span>}</label>
    {children({ id, ...(error ? { "aria-invalid": true as const } : {}), ...(described ? { "aria-describedby": described } : {}) })}
    {hint && <p className={styles.hint} id={`${id}-hint`}>{hint}</p>}
    {error && <p className={styles.error} id={`${id}-error`}>{error}</p>}
  </div>;
}

const numberOrUndefined = (value: string) => value.trim() === "" ? undefined : Number(value);

function ChoiceGroup<T extends string>({ blockKey, field, legend, options, labels, value, onChange, error }: {
  blockKey: string; field: ReportBlockField; legend: string; options: readonly T[]; labels: Record<T, string>; value: T[]; onChange: (next: T[]) => void; error?: string;
}) {
  const id = blockFieldId(blockKey, field);
  return <fieldset className={styles.choices} aria-describedby={error ? `${id}-error` : undefined} aria-invalid={error ? true : undefined}>
    <legend>{legend}</legend>
    <div className={styles.choiceRow}>
      {options.map((option, index) => <label className={styles.check} key={option}>
        <input id={index === 0 ? id : undefined} type="checkbox" checked={value.includes(option)}
          onChange={(event) => onChange(event.target.checked ? options.filter((item) => item === option || value.includes(item)) : value.filter((item) => item !== option))} />
        {labels[option]}
      </label>)}
    </div>
    {error && <p className={styles.error} id={`${id}-error`}>{error}</p>}
  </fieldset>;
}

/** Options that depend on the block type. Types without options say so instead of showing an empty area. */
export function BlockSettingsFields({ section, errors, onChange }: {
  section: ReportTemplateSection;
  errors: Partial<Record<ReportBlockField, string>>;
  onChange: (config: ReportBlockConfig) => void;
}) {
  const { config, key } = section;
  const patch = (next: Partial<ReportBlockConfig>) => onChange({ ...config, ...next });
  switch (section.type) {
    case "TEXT":
      return <div className={styles.grid}>
        <BlockField blockKey={key} field="maxLength" label="최대 글자 수" error={errors.maxLength} hint={`1부터 ${reportLimits.textMaxLength.toLocaleString("ko-KR")}까지 정할 수 있어요. 비워 두면 따로 제한하지 않아요.`}>
          {(aria) => <input {...aria} type="number" inputMode="numeric" min={1} max={reportLimits.textMaxLength} value={config.maxLength ?? ""} onChange={(event) => patch({ maxLength: numberOrUndefined(event.target.value) })} />}
        </BlockField>
        <BlockField blockKey={key} field="placeholder" label="입력칸 안내" error={errors.placeholder} hint="강사가 쓰기 전에 입력칸에 흐리게 보여요.">
          {(aria) => <input {...aria} type="text" value={config.placeholder ?? ""} onChange={(event) => patch({ placeholder: event.target.value || undefined })} />}
        </BlockField>
      </div>;
    case "GOAL_LIST":
      return <label className={styles.check}><input type="checkbox" checked={config.allowStudentNote ?? false} onChange={(event) => patch({ allowStudentNote: event.target.checked })} />학생별 한마디를 덧붙일 수 있어요</label>;
    case "GOAL_SCORES":
      return <div className={styles.stack}>
        <fieldset className={styles.choices} aria-describedby={errors.scale ? `${blockFieldId(key, "scale")}-error` : undefined}>
          <legend>평가 방식</legend>
          <div className={styles.choiceRow}>
            <label className={styles.check}><input id={blockFieldId(key, "scale")} type="radio" name={`${key}-scale`} checked={config.scale === "RUBRIC"} onChange={() => patch({ scale: "RUBRIC", passLevel: config.passLevel ?? 3 })} />단계로 평가</label>
            <label className={styles.check}><input type="radio" name={`${key}-scale`} checked={config.scale === "PERCENT"} onChange={() => patch({ scale: "PERCENT", passLevel: undefined })} />백분율로 평가</label>
          </div>
          {errors.scale && <p className={styles.error} id={`${blockFieldId(key, "scale")}-error`}>{errors.scale}</p>}
        </fieldset>
        {config.scale === "RUBRIC" && <BlockField blockKey={key} field="passLevel" label="도달로 볼 단계" error={errors.passLevel} hint="1이 가장 낮은 단계예요. 지표마다 단계 수가 달라도 이 단계 이상이면 도달로 봐요.">
          {(aria) => <input {...aria} className={styles.short} type="number" inputMode="numeric" min={1} max={reportLimits.passLevel} value={config.passLevel ?? ""} onChange={(event) => patch({ passLevel: numberOrUndefined(event.target.value) })} />}
        </BlockField>}
        <label className={styles.check}><input type="checkbox" checked={config.showAuto ?? false} onChange={(event) => patch({ showAuto: event.target.checked })} />강사에게 자동 계산 값을 함께 보여 줘요</label>
      </div>;
    case "METRICS":
      return <ChoiceGroup blockKey={key} field="metrics" legend="보여 줄 지표" options={reportMetrics} labels={reportMetricLabels} value={config.metrics ?? []} onChange={(metrics) => patch({ metrics })} error={errors.metrics} />;
    case "ACHIEVEMENTS":
      return <ChoiceGroup blockKey={key} field="allowedKinds" legend="고를 수 있는 기록" options={reportAchievementKinds} labels={reportAchievementKindLabels} value={config.allowedKinds ?? []} onChange={(allowedKinds) => patch({ allowedKinds })} error={errors.allowedKinds} />;
    case "STRENGTHS":
    case "IMPROVEMENTS":
      return <div className={styles.grid}>
        <BlockField blockKey={key} field="min" label="최소 항목 수" error={errors.min}>
          {(aria) => <input {...aria} type="number" inputMode="numeric" min={0} value={config.min ?? ""} onChange={(event) => patch({ min: numberOrUndefined(event.target.value) })} />}
        </BlockField>
        <BlockField blockKey={key} field="max" label="최대 항목 수" error={errors.max}>
          {(aria) => <input {...aria} type="number" inputMode="numeric" min={1} value={config.max ?? ""} onChange={(event) => patch({ max: numberOrUndefined(event.target.value) })} />}
        </BlockField>
      </div>;
    default:
      return <p className={styles.none}>이 블록은 따로 정할 설정이 없어요.</p>;
  }
}

/** One-line description of the options, for read-only versions and collapsed rows. */
export function describeBlockSettings(section: ReportTemplateSection): string | null {
  const { config } = section;
  switch (section.type) {
    case "TEXT": return config.maxLength ? `최대 ${config.maxLength.toLocaleString("ko-KR")}자` : null;
    case "GOAL_LIST": return config.allowStudentNote ? "학생별 한마디 허용" : null;
    case "GOAL_SCORES": return config.scale === "PERCENT" ? "백분율로 평가" : `단계로 평가, ${config.passLevel ?? "?"}단계 이상 도달`;
    case "METRICS": return (config.metrics ?? []).map((metric) => reportMetricLabels[metric]).join(", ") || null;
    case "ACHIEVEMENTS": return (config.allowedKinds ?? []).map((kind) => reportAchievementKindLabels[kind]).join(", ") || null;
    case "STRENGTHS":
    case "IMPROVEMENTS": {
      const range = [config.min !== undefined ? `최소 ${config.min}개` : null, config.max !== undefined ? `최대 ${config.max}개` : null].filter(Boolean);
      return range.length ? range.join(", ") : null;
    }
    default: return null;
  }
}
