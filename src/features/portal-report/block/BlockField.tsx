import type { ReactNode } from "react";
import type { ReportFieldError } from "../../../entities/portal-report/block-models";
import { FormField } from "../../../shared/ui/FormControls";
import type { FieldFeedback } from "./block-input-types";
import styles from "./ReportBlockInputs.module.css";

/** Visible label, the control, an optional length counter and the field's own validation message. */
export function BlockField({ label, path, field, count, className, children }: { label: string; path: string; field: FieldFeedback; count?: ReactNode; className?: string; children: ReactNode }) {
  return <div className={[styles.field, className].filter(Boolean).join(" ")}>
    <FormField label={label}>{children}</FormField>
    {count}
    {field.message(path)}
  </div>;
}

export function lengthCount(value: string, max: number) {
  const length = value.trim().length;
  return <small className={styles.count} data-invalid={length > max || undefined}>{length.toLocaleString("ko-KR")}/{max.toLocaleString("ko-KR")}자</small>;
}

export function fieldFeedback(index: number, errors: ReportFieldError[]): FieldFeedback {
  const id = (path: string) => `report-block-${index}-${path.replace(/[^a-zA-Z0-9]+/g, "-")}`;
  const find = (path: string) => errors.find(item => item.field === path);
  return {
    attrs: path => find(path) ? { "aria-invalid": true, "aria-describedby": id(path) } : {},
    message: path => { const error = find(path); return error ? <small id={id(path)} className={styles.fieldError}>{error.message}</small> : null; },
  };
}
