import { useId, type ReactNode } from "react";
import type { ReportFieldError } from "../../../entities/portal-report/block-models";
import type { ReportTemplateSection } from "../../../entities/report-template/models";
import styles from "./ReportBlockFrame.module.css";

/** `items[1].remedy` → `2번 항목`, so a message names the row it belongs to. */
export function fieldPlace(field: string) {
  const item = /^items\[(\d+)\]/.exec(field), extra = /^extra\[(\d+)\]/.exec(field);
  if (item) return `${Number(item[1]) + 1}번 항목`;
  if (extra) return `직접 추가 ${Number(extra[1]) + 1}번`;
  return "";
}

type Props = {
  index: number;
  section: ReportTemplateSection | undefined;
  label: string;
  hidden: boolean;
  disabled: boolean;
  errors: ReportFieldError[];
  onHiddenChange: (hidden: boolean) => void;
  /** Block-level draft assistant. Its entry button sits at the end of the heading row; its panel wraps to a full row. */
  assist?: ReactNode;
  /** 보호자에게 보이는 내용에 가림 표식이 남아 있다. 고칠 때까지 블록에 경고를 둔다. */
  masked?: boolean;
  children: ReactNode;
};

/** One template section: heading, audience, per-report hide switch and the block's validation messages. */
export function ReportBlockFrame({ index, section, label, hidden, disabled, errors, onHiddenChange, assist, masked = false, children }: Props) {
  const headingId = useId(), errorId = useId();
  const parentVisible = section?.parentVisible ?? false, required = section?.required ?? false;
  return <section className={styles.frame} aria-labelledby={headingId} data-block-index={index} data-block-type={section?.type ?? "UNKNOWN"} data-report-error={errors.length ? "" : undefined} tabIndex={errors.length ? -1 : undefined} aria-describedby={errors.length ? errorId : undefined}>
    <header className={styles.head}>
      <h3 id={headingId}>{label}</h3>
      <span className={styles.tags}>
        <span className={styles.tag}>{required ? "필수" : "선택"}</span>
        {!parentVisible && <span className={styles.tag} data-tone="internal">보호자에게 보이지 않음</span>}
      </span>
      {assist && <div className={styles.assist}>{assist}</div>}
    </header>
    {section?.help && <p className={styles.help}>{section.help}</p>}
    {masked && <p className={styles.masked} data-masked-warning>[다른 학생] 같은 가림 표시가 남아 있어요. 그대로 저장할 수는 있지만, 실제 표현으로 고치기 전에는 공개할 수 없어요.</p>}
    {errors.length > 0 && <ul className={styles.errors} id={errorId}>{errors.map((error, i) => <li key={i}>{[fieldPlace(error.field), error.message].filter(Boolean).join(": ")}</li>)}</ul>}
    <div className={styles.body} data-hidden={hidden || undefined}>{children}</div>
    {parentVisible && !required && <label className={styles.hide}><input type="checkbox" checked={hidden} disabled={disabled} onChange={event => onHiddenChange(event.target.checked)} />이 리포트에서는 보호자에게 숨기기</label>}
  </section>;
}
