import { PortalReportWorkspace } from "../../features/portal-report/PortalReportWorkspace";
import type { PortalReportAccess } from "../../entities/portal-report/models";
import type { AiAssistAccess } from "../../entities/ai-assist/models";
import { ReportDraftAssistant } from "../../features/ai-assist/ReportDraftAssistant";
import { FeedbackWorkflowDetail, type FeedbackWorkflowActions } from "../../features/feedback/FeedbackWorkflowDetail";
import { Link } from "react-router-dom";
import { useState, type ComponentProps } from "react";
import type { FeedbackDeliveryState, FeedbackPhase, FeedbackSemester, FeedbackTarget, TermFeedback } from "../../entities/feedback/api/feedback-mapper";
import { feedbackDeliveryKey } from "../../entities/feedback/api/feedback-mapper";
import { FeedbackEditor } from "../../features/feedback/FeedbackEditor";
import { FormField, SelectControl, TextInput } from "../../shared/ui/FormControls";
import { LoadingSkeleton } from "../../shared/ui/LoadingSkeleton";
import { useDiscardConfirmation } from "../../shared/ui/useUnsavedChanges";
import styles from "./FeedbackPage.module.css";

type Props = FeedbackWorkflowActions & Pick<ComponentProps<typeof FeedbackEditor>, "onSaveDraft" | "onSend" | "isSaving" | "isSending"> & {
  isWorkflowPending: boolean;
  portalReports: PortalReportAccess;
  /** 리포트 서술형 블록의 초안 도우미. 없거나 꺼져 있으면 버튼을 그리지 않는다. */
  reportAssist?: AiAssistAccess | null;
  canReviewReports: boolean;
  canReadStudents: boolean;
  canWrite: boolean;
  semesters: FeedbackSemester[];
  targets: FeedbackTarget[];
  entries: TermFeedback[];
  deliveries: Record<string, FeedbackDeliveryState>;
  isLoading: boolean;
  error: Error | null;
  onRetry: () => void;
};
const phases: Array<[FeedbackPhase, string]> = [["beginning", "학기 초"], ["middle", "학기 중"], ["ending", "학기 마무리"]];
const reportPhases = { beginning: "BEGINNING", middle: "MIDDLE", ending: "ENDING" } as const;
const writable = (target: FeedbackTarget) => target.enrollmentStatus === "enrolled" || target.enrollmentStatus === "paused";
const statuses = [["all", "전체"], ["required", "작성 필요"], ["draft", "작성 중"], ["sent", "연락 완료"], ["skipped", "제외"]] as const;

export function FeedbackPage(props: Props) {
  const { canReadStudents, canWrite, semesters, targets, entries, deliveries, isLoading, error, onRetry } = props;
  const [view, setView] = useState<"feedback" | "report">("feedback");
  const [reportPending, setReportPending] = useState(false);
  const [revision, setRevision] = useState(0);
  const [semester, setSemester] = useState("");
  const [phase, setPhase] = useState<FeedbackPhase>("beginning");
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const { confirmDiscard } = useDiscardConfirmation();
  const semesterId = semester || semesters.find((item) => item.status === "current")?.id || semesters[0]?.id;
  const scoped = targets.filter((target) => target.semester.id === semesterId && (view === "report" || writable(target) || !!target.phases.find((item) => item.phase === phase)?.feedbackId) && `${target.student.name} ${target.course.name} ${target.instructor?.name ?? ""}`.includes(search.trim()));
  const filtered = scoped.filter((target) => view === "report" || status === "all" || target.phases.find((item) => item.phase === phase)?.status === status);
  const target = filtered.find((item) => item.enrollmentId === selected) ?? filtered[0];
  const slot = target?.phases.find((item) => item.phase === phase);
  const entry = target && entries.find((item) => item.enrollmentId === target.enrollmentId && item.semester.id === target.semester.id && item.phase === phase);
  const pending = props.isSaving || props.isSending || props.isWorkflowPending || reportPending;
  const change = (action: () => void) => { if (!pending) confirmDiscard(() => { setRevision((value) => value + 1); action(); }); };

  if (isLoading && !targets.length) return <LoadingSkeleton label="피드백을 불러오는 중" />;
  if (error) return <section className="section-panel" role="alert"><p>피드백을 불러오지 못했습니다.</p><button className="ghost-button" onClick={onRetry} type="button">다시 불러오기</button></section>;
  return <section className={styles.page} data-testid="feedback-page" aria-busy={pending || isLoading}>
    <div className={styles.toolbar}>
      <FormField label="학기"><SelectControl aria-label="피드백 학기" disabled={pending} value={semesterId ?? ""} onChange={(event) => change(() => { setSemester(event.target.value); setSelected(null); })}>{semesters.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</SelectControl></FormField>
      <div className={styles.phases} role="group" aria-label={view === "report" ? "리포트 유형" : "피드백 단계"}>{phases.map(([value, label]) => <button key={value} disabled={pending} aria-pressed={phase === value} onClick={() => change(() => { setPhase(value); if (view === "feedback") setSelected(null); })} type="button">{label}</button>)}</div>
    </div>
    <div className={styles.layout}>
      <aside className={`section-panel ${styles.list}`} aria-label="피드백 대상">
        <FormField label="대상 검색"><TextInput aria-label="피드백 대상 검색" disabled={pending} value={search} onChange={(event) => change(() => setSearch(event.target.value))} placeholder="학생, 과정, 강사 검색" /></FormField>
        {view === "feedback" && <div className={styles.filters}>{statuses.map(([value, label]) => <button key={value} disabled={pending} aria-pressed={status === value} onClick={() => change(() => setStatus(value))} type="button">{label} {scoped.filter((item) => value === "all" || item.phases.find((part) => part.phase === phase)?.status === value).length}</button>)}</div>}
        <div className={styles.rows}>{filtered.map((item) => <button key={item.enrollmentId} disabled={pending} aria-pressed={target?.enrollmentId === item.enrollmentId} onClick={() => change(() => setSelected(item.enrollmentId))} type="button"><span><strong>{item.student.name}</strong><small>{item.course.name} · {item.instructor?.name ?? "미배정"}</small></span>{view === "feedback" && <em>{item.phases.find((part) => part.phase === phase)?.statusLabel}</em>}</button>)}</div>
        {!filtered.length && <p role="status">조건에 맞는 피드백 대상이 없습니다.</p>}
      </aside>
      <div className={styles.workspace} data-testid="feedback-workspace">{canWrite && <div className={styles.tabs} aria-label="작성 종류"><button type="button" disabled={pending} aria-pressed={view === "feedback"} onClick={() => change(() => setView("feedback"))}>학기 피드백 · 문자</button><button type="button" disabled={pending} aria-pressed={view === "report"} onClick={() => change(() => setView("report"))}>포털 리포트</button></div>}
      {view === "report" && target && canWrite ? <PortalReportWorkspace key={`${target.enrollmentId}:${target.semester.id}:${phase}:${revision}`} target={target} phase={reportPhases[phase]} access={props.portalReports} canReview={props.canReviewReports} onPending={setReportPending} renderAssist={props.reportAssist ? slot => <ReportDraftAssistant assist={props.reportAssist} slot={slot} /> : undefined} /> : target && slot ? slot.status === "sent" && !entry ? <article className="section-panel"><h2>{canReadStudents ? <Link className={styles.profileLink} to={`/students?student=${encodeURIComponent(target.student.id)}&view=profile`}>{target.student.name}</Link> : target.student.name} · {slot.phaseLabel}</h2><p>{target.semester.name} · {target.course.name}</p><p>연락 완료로 기록된 대상입니다. 저장된 피드백 본문은 없습니다.</p></article> : canWrite && writable(target) ? <FeedbackWorkflowDetail isAdmin={props.isAdmin} onReadWorkflow={props.onReadWorkflow} onMutateWorkflow={props.onMutateWorkflow} canReadStudents={canReadStudents} key={`${target.semester.id}:${target.enrollmentId}:${phase}:${revision}`} target={target} phase={phase} entry={entry} delivery={entry ? deliveries[feedbackDeliveryKey(entry.id, entry.version)] : undefined} isSaving={props.isSaving} isSending={props.isSending} onSaveDraft={props.onSaveDraft} onSend={props.onSend} /> : <article className="section-panel"><h2>{canReadStudents ? <Link className={styles.profileLink} to={`/students?student=${encodeURIComponent(target.student.id)}&view=profile`}>{target.student.name}</Link> : target.student.name} · {slot.phaseLabel}</h2><p>{target.semester.name} · {target.course.name} · 작성 강사 {entry?.author.name ?? "미등록"}</p><p>{target.enrollmentStatusLabel} 수강의 저장 이력입니다.</p><p>{entry?.body ?? "저장된 본문을 불러오지 못했습니다."}</p></article> : <article className="section-panel"><h2>학기 피드백</h2><p>학기와 검색 조건을 확인해 주세요.</p></article>}
      </div>
    </div>
  </section>;
}
