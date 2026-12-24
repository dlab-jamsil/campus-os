import type { ReportFieldError, ReportPeriod } from "../../../entities/portal-report/block-models";
import { FormField, TextInput } from "../../../shared/ui/FormControls";
import styles from "./ReportBlockEditor.module.css";

type Props = { period: ReportPeriod; applied: ReportPeriod | null; min: string; max: string; computedAt: string | null; error: ReportFieldError | undefined; disabled: boolean; onChange: (period: ReportPeriod) => void; onRefresh: () => void };
const time = (value: string) => new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(value));

/** Period of the automatic suggestions. Recalculating changes only suggestions, never what the writer entered. */
export function ReportPeriodPanel({ period, applied, min, max, computedAt, error, disabled, onChange, onRefresh }: Props) {
  return <section className={styles.period} aria-labelledby="report-period-title" data-report-error={error ? "" : undefined} tabIndex={error ? -1 : undefined}>
    <div className={styles.periodHead}><h3 id="report-period-title">집계 기간</h3><p className={styles.meta}>{computedAt ? `${time(computedAt)}에 계산했어요.` : "아직 계산하지 않았어요."} 다시 계산해도 입력한 값과 문구는 그대로예요.</p></div>
    <p className={styles.meta} data-testid="report-applied-period">{applied ? `적용된 기간 ${applied.from} ~ ${applied.through}` : "아직 적용된 기간이 없어요."}{applied && (period.from !== applied.from || period.through !== applied.through) ? " · 바꾼 날짜는 다시 계산해야 적용돼요." : ""}</p>
    {error && <p className={styles.fieldError}>{error.message}</p>}
    <div className={styles.periodFields}>
      <FormField label="집계 시작일"><TextInput type="date" min={min} max={max} value={period.from} disabled={disabled} aria-invalid={!!error || undefined} onChange={event => onChange({ ...period, from: event.target.value })} /></FormField>
      <FormField label="집계 종료일"><TextInput type="date" min={min} max={max} value={period.through} disabled={disabled} aria-invalid={!!error || undefined} onChange={event => onChange({ ...period, through: event.target.value })} /></FormField>
      <button type="button" className="ghost-button" disabled={disabled} onClick={onRefresh}>자동 제안값 다시 계산</button>
    </div>
  </section>;
}
