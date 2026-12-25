import { useEffect, useState } from "react";
import type { PortalReportAccess, ReportScope } from "../../../entities/portal-report/models";
import { reportEventLabels, type ReportEvent } from "../../../entities/portal-report/review-models";
import styles from "./ReportEventHistory.module.css";

type Props = { scope: ReportScope; access: Pick<PortalReportAccess, "events">; version: number };
type State = { kind: "idle" } | { kind: "loading" } | { kind: "error" } | { kind: "ready"; events: ReportEvent[] };

const at = (value: string) => new Date(value).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

/** Who changed the report status and when, newest first. Loads when opened and again after each version change. */
export function ReportEventHistory({ scope, access, version }: Props) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<State>({ kind: "idle" });
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!open) return;
    let active = true;
    setState({ kind: "loading" });
    access.events(scope).then(events => { if (active) setState({ kind: "ready", events }); }).catch(() => { if (active) setState({ kind: "error" }); });
    return () => { active = false; };
  }, [open, access, scope.enrollmentId, scope.semesterId, scope.phase, version, reload]);

  return <details className={styles.history} onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>상태 이력</summary>
    {state.kind === "loading" && <p className={styles.meta} role="status">이력을 불러오는 중이에요.</p>}
    {state.kind === "error" && <div className={styles.state} role="alert"><p>이력을 불러오지 못했어요.</p><button type="button" className="ghost-button" onClick={() => setReload(value => value + 1)}>다시 불러오기</button></div>}
    {state.kind === "ready" && (state.events.length ? <ol className={styles.list} aria-label="리포트 상태 이력">
      {[...state.events].reverse().map(event => <li key={event.id} data-action={event.action}>
        <div className={styles.line}><strong>{reportEventLabels[event.action]}</strong><span className={styles.meta}>{event.actorName} · <time dateTime={event.createdAt}>{at(event.createdAt)}</time></span></div>
        {event.comment && <p className={styles.comment}>{event.comment}</p>}
      </li>)}
    </ol> : <p className={styles.meta}>아직 남은 이력이 없어요. 이력은 이번 배포 이후의 변경부터 쌓여요.</p>)}
  </details>;
}
