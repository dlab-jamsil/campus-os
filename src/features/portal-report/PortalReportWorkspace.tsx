import { useEffect, useState, type ReactNode } from "react";
import type { FeedbackTarget } from "../../entities/feedback/api/feedback-mapper";
import type { ReportAssistSlot } from "../../entities/portal-report/block-models";
import { reportRequestError } from "../../entities/portal-report/block-content";
import { portalReportPhaseLabels, type PortalReport, type PortalReportAccess } from "../../entities/portal-report/models";
import type { ReportPhase } from "../../entities/report-template/models";
import { ReportBlockEditor } from "./block/ReportBlockEditor";
import { PortalReportEditor } from "./PortalReportEditor";
import { ReportEventHistory } from "./review/ReportEventHistory";
import { ReportReviewActions } from "./review/ReportReviewActions";
import type { ReviewSlot } from "./review/review-slot";
import styles from "./PortalReportWorkspace.module.css";

type Props = { target: FeedbackTarget; phase: ReportPhase; access: PortalReportAccess; canReview: boolean; onPending: (pending: boolean) => void; renderAssist?: (slot: ReportAssistSlot) => ReactNode };
type State = { kind: "loading" } | { kind: "error" } | { kind: "ready"; report: PortalReport | null; legacy: boolean };

/**
 * Opens the report of one enrollment, semester and phase in the editor that matches its format:
 * template blocks for contentSchema 2, the three fixed sections for existing contentSchema 1 reports.
 */
export function PortalReportWorkspace({ target, phase, access, canReview, onPending, renderAssist }: Props) {
  const [state, setState] = useState<State>({ kind: "loading" });
  const [reload, setReload] = useState(0);
  const [starting, setStarting] = useState(false), [startError, setStartError] = useState<{ message: string; templateMissing: boolean } | null>(null);
  const scope = { enrollmentId: target.enrollmentId, semesterId: target.semester.id, studentId: target.student.id, phase };
  useEffect(() => {
    let active = true;
    setState({ kind: "loading" }); setStartError(null);
    access.load(scope).then(report => { if (active) setState({ kind: "ready", report, legacy: false }); }).catch(() => { if (active) setState({ kind: "error" }); });
    return () => { active = false; };
  }, [access, target.enrollmentId, target.semester.id, phase, reload]);
  useEffect(() => { onPending(starting); }, [starting, onPending]);

  const start = async () => {
    setStarting(true); setStartError(null);
    try { setState({ kind: "ready", report: await access.draft(scope), legacy: false }); }
    catch (cause) { const failure = reportRequestError(cause); setStartError({ message: failure.message, templateMissing: failure.code === "PORTAL_REPORT_TEMPLATE_REQUIRED" }); }
    finally { setStarting(false); }
  };
  const reopen = () => setReload(value => value + 1);
  const phaseLabel = portalReportPhaseLabels[phase];
  const renderReview: ReviewSlot = ({ report, dirty, disabled, lock, adopt }) => ({
    actions: <ReportReviewActions scope={scope} studentName={target.student.name} phaseLabel={phaseLabel} report={report} access={access} canReview={canReview} dirty={dirty} disabled={disabled} onPending={onPending} onLock={lock} onResult={outcome => adopt(outcome.report, outcome.tone, outcome.message)} />,
    history: <ReportEventHistory scope={scope} access={access} version={report.version} />,
  });

  if (state.kind === "loading") return <article className={`section-panel ${styles.panel}`} aria-busy="true"><p role="status">{phaseLabel} 리포트를 불러오는 중이에요.</p></article>;
  if (state.kind === "error") return <article className={`section-panel ${styles.panel}`}><p role="alert">리포트를 불러오지 못했어요. 다시 시도해 주세요.</p><button className="ghost-button" type="button" onClick={reopen}>다시 불러오기</button></article>;
  const { report } = state;
  if (report?.contentSchema === 2) return <ReportBlockEditor key={`${report.id}:${reload}`} target={target} phase={phase} initialReport={report} access={access} canIssueLinks={canReview} onPending={onPending} onSchemaChanged={reopen} renderAssist={renderAssist} renderReview={renderReview} />;
  if (report?.contentSchema === 1 || state.legacy) return <PortalReportEditor key={`${report?.id ?? "new"}:${reload}`} target={target} phase={phase} initialReport={report?.contentSchema === 1 ? report : null} access={access} canReview={canReview} onPending={onPending} onSchemaChanged={reopen} renderReview={renderReview} />;
  return <article className={`section-panel ${styles.panel}`} aria-labelledby="report-start-title">
    <header className={styles.header}><h2 id="report-start-title">{target.student.name} · {phaseLabel} 리포트</h2><p className={styles.meta}>{target.semester.name} · {target.course.name} · 담당 {target.instructor?.name ?? "미배정"}</p></header>
    <p>아직 작성한 {phaseLabel} 리포트가 없어요. 관리자가 게시한 양식과 확정된 수업 학기 학습 목표로 초안을 만들어요.</p>
    {startError && <p className={styles.alert} role="alert">{startError.message}</p>}
    <div className={styles.actions}>
      {!startError?.templateMissing && <button type="button" className="primary-button" disabled={starting} onClick={() => void start()}>양식으로 작성 시작</button>}
      {startError?.templateMissing && <button type="button" className="primary-button" disabled={starting} onClick={() => setState({ kind: "ready", report: null, legacy: true })}>기존 세 칸 형식으로 작성</button>}
    </div>
    <p className={styles.meta}>학부모 포털에 공개하는 리포트예요. 공개해도 문자는 보내지 않아요.</p>
  </article>;
}
