import { RefreshCw } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import type { ReactNode } from "react";
import { useState } from "react";
import type { LifecycleInput, SeatHoldLoader, StudentLifecycle, StudentStatusPeriod } from "../../entities/student/api/student-lifecycle-repository";
import { lifecycleActionLabels, lifecycleFailureLabels, lifecycleStatusLabels, periodStateLabels } from "../../entities/student/student-lifecycle-labels";
import { formatKoreaDateTime } from "../../shared/lib/korea-date";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { StudentLifecycleModal } from "./StudentLifecycleModal";
import styles from "./StudentLifecyclePanel.module.css";

export type StudentLifecycleControl = {
  semesterSummary?: ReactNode;
  canManage: boolean;
  query: { data: StudentLifecycle | null; isLoading: boolean; error: Error | null; retry: () => void };
  change: { execute: (input: LifecycleInput) => Promise<void>; isPending: boolean };
  seatHolds: SeatHoldLoader;
};
export type LifecycleClassOption = { id: string; name: string; lastSessionDate?: string };
export function StudentLifecyclePanel({ control, name, classes, actionsOnly = false, hideActions = false }: { actionsOnly?: boolean; hideActions?: boolean; control: StudentLifecycleControl; name: string; classes: LifecycleClassOption[] }) {
  const { query, canManage, change } = control;
  const [action, setAction] = useState<{ kind: LifecycleInput["action"]; period?: StudentStatusPeriod } | null>(null);
  const data = query.data;
  const disabled = query.isLoading || Boolean(query.error) || change.isPending;
  const openPeriod = data?.periods.some((p) => ["SCHEDULED", "ACTIVE", "BLOCKED"].includes(p.state));
  return <section className={actionsOnly ? styles.headerActions : styles.panel} aria-label={actionsOnly ? "재원 상태 변경" : "재원 상태와 이력"}>
    {!actionsOnly && <><div className={styles.heading}><h3>재원 상태</h3>{data && <StatusBadge status={lifecycleStatusLabels[data.status]} />}</div>
    {query.isLoading && <p role="status">재원 상태를 확인하고 있습니다.</p>}
    {query.error && <p role="alert">재원 상태를 불러오지 못했습니다.</p>}
    <IconButton label="상태 새로고침" disabled={query.isLoading || change.isPending} onClick={query.retry} type="button"><RefreshCw aria-hidden="true" size={18} /></IconButton></>}
    {data && <>
      {canManage && !hideActions && <div className={styles.actions}>
        {data.status === "ACTIVE" && !openPeriod && <button className={`ghost-button ${styles.actionButton}`} disabled={disabled} onClick={() => setAction({ kind: "pauses" })} type="button">휴원 등록</button>}
        {data.status !== "WITHDRAWN" && !data.periods.some((p) => p.kind === "WITHDRAWAL" && p.state === "SCHEDULED") && <button className={`ghost-button ${styles.actionButton}`} disabled={disabled} onClick={() => setAction({ kind: "withdrawals" })} type="button">퇴원 처리</button>}
      </div>}
      {!actionsOnly && <>{data.periods.length === 0 ? <p className={styles.muted}>등록된 휴원·퇴원 기간이 없습니다.</p> : <ul className={styles.periods}>{data.periods.map((period) => <li key={period.id}>
        <div className={styles.heading}><strong>{period.kind === "PAUSE" ? "휴원" : "퇴원"} {period.startDate}부터</strong><StatusBadge status={periodStateLabels[period.state]} tone={period.state === "BLOCKED" ? "action" : undefined} /></div>
        {period.kind === "PAUSE" && <p>복귀 예정 {period.returnDate ?? "미정 · 수동 복귀"} · {period.holdSeat ? "자리 유지" : "자리 비움"}</p>}
        {period.endDate && <p>실제 종료 {period.endDate}</p>}
        {period.reason && <p>{period.reason}</p>}
        {period.failureCode && <p role="status">{lifecycleFailureLabels[period.failureCode]}</p>}
        {canManage && period.state === "SCHEDULED" && <button className="ghost-button" disabled={disabled} onClick={() => setAction({ kind: "status-cancellations", period })} type="button">예약 취소</button>}
        {canManage && ["ACTIVE", "BLOCKED"].includes(period.state) && <button className={`ghost-button ${styles.actionButton}`} disabled={disabled} onClick={() => setAction({ kind: "returns", period })} type="button">{period.kind === "WITHDRAWAL" ? "재등록" : "복귀 처리"}</button>}
      </li>)}</ul>}
      <details className={styles.history}><summary data-disclosure="">상태 이력 {data.history.length}건 · 수강 이력 {data.enrollments.length}건</summary>
        <ul>{[...data.history].reverse().map((event) => <li key={event.id}><strong>{lifecycleActionLabels[event.action]}</strong><span>{event.effectiveDate} 적용 · {formatKoreaDateTime(event.occurredAt)}</span>{event.failureCode && <span>{lifecycleFailureLabels[event.failureCode]}</span>}</li>)}</ul>
        <ul>{data.enrollments.map((enrollment) => <li key={enrollment.id}><strong>{enrollment.className}</strong><span>{enrollment.effectiveFrom}부터 {enrollment.effectiveTo ? `${enrollment.effectiveTo} 전까지` : "수강 중"}</span><span>{({ ENROLLED: "재원", PAUSED: "휴원", WITHDRAWN: "수강 종료", COMPLETED: "수료" })[enrollment.status]}</span></li>)}</ul>
      </details>
      <p className={styles.muted}>휴원·퇴원 후에도 출결, 피드백, 작품과 수강 이력은 남습니다. 로그인 계정 삭제는 계정 관리의 별도 작업입니다.</p></>}
    </>}
    {action && data && <StudentLifecycleModal semesterSummary={control.semesterSummary} action={action.kind} classes={classes} data={data} isPending={change.isPending} name={name} onClose={() => setAction(null)} onReload={query.retry} onSubmit={change.execute} period={action.period ? data.periods.find((p) => p.id === action.period?.id) ?? action.period : undefined} seatHolds={control.seatHolds} />}
  </section>;
}
