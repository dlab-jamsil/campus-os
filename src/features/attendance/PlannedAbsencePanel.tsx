import { useEffect, useRef, useState, type FormEvent } from "react";
import type { AttendanceRow } from "../../entities/models";
import { defaultPlannedAbsenceReason, plannedAbsenceReasonMaxLength } from "../../entities/attendance/planned-absence";
import { TextInput } from "../../shared/ui/FormControls";
import styles from "./PlannedAbsencePanel.module.css";

export type PlannedAbsenceActions = {
  /** 저장에 실패하면 사람이 읽을 수 있는 메시지로 reject한다. 성공하면 서버가 기존 행을 돌려줬는지 알린다. */
  register: (row: AttendanceRow, reason: string) => Promise<{ existing: boolean }>;
  cancel: (row: AttendanceRow) => Promise<boolean>;
};

const rowToken = (row: AttendanceRow) => row.enrollmentId && row.sessionId ? `${row.enrollmentId}-${row.sessionId}` : row.id;
export const plannedAbsenceReasonId = (row: AttendanceRow) => `planned-absence-reason-${rowToken(row)}`;
const plannedAbsenceSectionId = (row: AttendanceRow) => `planned-absence-${rowToken(row)}`;
/** 결석 예정이 있으면 그 영역, 없으면 사유 입력으로 초점을 옮긴다. */
export const plannedAbsenceFocusId = (row: AttendanceRow) => row.plannedAbsence ? plannedAbsenceSectionId(row) : plannedAbsenceReasonId(row);

export function PlannedAbsencePanel({ actions, canRegister, futureDate, onErrorChange, pending, row, studentLabel }: {
  actions: PlannedAbsenceActions;
  /** 상세에 남길 오류가 있는지 알린다. 데스크톱 표는 이 동안 상세 행을 숨기지 않는다. */
  onErrorChange?: (hasError: boolean) => void;
  canRegister: boolean;
  futureDate: boolean;
  pending: boolean;
  row: AttendanceRow;
  studentLabel: string;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const planned = row.plannedAbsence;
  const busy = pending || saving;
  const section = useRef<HTMLElement>(null);
  useEffect(() => { onErrorChange?.(Boolean(error)); }, [error, onErrorChange]);
  const [justRegistered, setJustRegistered] = useState(false);
  // 등록 직후 결과 영역으로 초점을 옮기고 화면 가운데로 올려 하단 안내에 취소 버튼이 가리지 않게 한다.
  useEffect(() => {
    if (!justRegistered || !planned) return;
    setJustRegistered(false);
    section.current?.focus({ preventScroll: true });
    section.current?.scrollIntoView({ block: "start" });
  }, [justRegistered, planned]);

  const run = async (task: () => Promise<unknown>) => {
    setSaving(true);
    setError("");
    try {
      await task();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "결석 예정을 저장하지 못했어요. 다시 시도해 주세요.");
    } finally {
      setSaving(false);
    }
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    void run(async () => {
      await actions.register(row, reason);
      setReason("");
      setJustRegistered(true);
    });
  };

  // 저장이 거절된 뒤 최신 명단에서 더 등록할 수 없게 돼도 이유는 남겨 둔다.
  if (!planned && !canRegister) return error ? <p className={styles.error} role="alert">{error}</p> : null;

  if (planned) {
    return <section className={styles.panel} aria-label={`${studentLabel} 결석 예정`} id={plannedAbsenceSectionId(row)} ref={section} tabIndex={-1}>
      <dl className={styles.facts}>
        <div><dt>결석 예정 사유</dt><dd>{planned.reason}</dd></div>
        <div><dt>등록</dt><dd>{planned.createdByName}</dd></div>
      </dl>
      <p className={styles.hint}>당일 출결에서 결석을 기록해야 보강과 결석 알림이 생겨요.</p>
      <div className={styles.actions}>
        <button className="ghost-button" disabled={busy} onClick={() => void run(() => actions.cancel(row))} type="button"
          aria-label={`${studentLabel} 결석 예정 취소`}>{saving ? "취소하는 중" : "결석 예정 취소"}</button>
      </div>
      {error && <p className={styles.error} role="alert">{error}</p>}
    </section>;
  }

  return <form className={styles.panel} aria-label={`${studentLabel} 결석 예정 등록`} onSubmit={submit}>
    {futureDate && <p className={styles.hint}>다가올 수업은 결석 대신 결석 예정으로 기록해요. 보강과 결석 알림은 당일 결석을 기록할 때 생겨요.</p>}
    <label className={styles.field} htmlFor={plannedAbsenceReasonId(row)}>결석 예정 사유 <small>(선택)</small></label>
    <div className={styles.actions}>
      <TextInput className={styles.input} readOnly={busy} id={plannedAbsenceReasonId(row)} maxLength={plannedAbsenceReasonMaxLength}
        onChange={(event) => setReason(event.target.value)} placeholder={defaultPlannedAbsenceReason} type="text" value={reason} />
      <button className="primary-button" disabled={busy} type="submit" aria-label={`${studentLabel} 결석 예정 등록`}>{saving ? "등록하는 중" : "결석 예정 등록"}</button>
    </div>
    {error && <p className={styles.error} role="alert">{error}</p>}
  </form>;
}
