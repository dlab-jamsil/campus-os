import { PortalReportWorkspace } from "../../features/portal-report/PortalReportWorkspace";
import { ReportNoticePanel } from "../../features/portal-report/ReportNoticePanel";
import type { PortalReportAccess } from "../../entities/portal-report/models";
import type { AiAssistAccess } from "../../entities/ai-assist/models";
import { ReportDraftAssistant } from "../../features/ai-assist/ReportDraftAssistant";
import type { ReportNoticeAccess, ReportNoticePhase } from "../../entities/portal-report/notice-models";
import { FeedbackWorkflowDetail, type FeedbackWorkflowActions } from "../../features/feedback/FeedbackWorkflowDetail";
import { FeedbackHistoryArticle } from "../../features/feedback/FeedbackHistoryArticle";
import { useState } from "react";
import type { FeedbackPhase, FeedbackSemester, FeedbackTarget, TermFeedback } from "../../entities/feedback/api/feedback-mapper";
import { FormField, SelectControl, TextInput } from "../../shared/ui/FormControls";
import { LoadingSkeleton } from "../../shared/ui/LoadingSkeleton";
import { PageTabs } from "../../shared/ui/PageTabs";
import { SegmentedControl } from "../../shared/ui/SegmentedControl";
import { useDiscardConfirmation } from "../../shared/ui/useUnsavedChanges";
import styles from "./FeedbackPage.module.css";

type Props = FeedbackWorkflowActions & {
  isWorkflowPending: boolean;
  portalReports: PortalReportAccess;
  /** 리포트 서술형 블록의 초안 도우미. 없거나 꺼져 있으면 버튼을 그리지 않는다. */
  reportAssist?: AiAssistAccess | null;
  reportNotices: ReportNoticeAccess;
  canReviewReports: boolean;
  canReadStudents: boolean;
  canWrite: boolean;
  semesters: FeedbackSemester[];
  targets: FeedbackTarget[];
  entries: TermFeedback[];
  isLoading: boolean;
  error: Error | null;
  onRetry: () => void;
};
type View = "feedback" | "report" | "notice";
const phases: Array<{ value: FeedbackPhase; label: string }> = [{ value: "beginning", label: "학기 초" }, { value: "middle", label: "학기 중" }, { value: "ending", label: "학기 마무리" }];
const wirePhase: Record<FeedbackPhase, ReportNoticePhase> = { beginning: "BEGINNING", middle: "MIDDLE", ending: "ENDING" };
const views: readonly { value: View; label: string }[] = [{ value: "feedback", label: "지난 학기 피드백" }, { value: "report", label: "포털 리포트" }, { value: "notice", label: "리포트 안내" }];
const workflowOpen = (target: FeedbackTarget) => target.enrollmentStatus === "enrolled" || target.enrollmentStatus === "paused";
// 학기 피드백 문자는 3단계 리포트로 통합되어(백엔드 #542) 이 화면은 지난 기록만 읽는다. 기록이 없는 단계는 `기록 없음`으로 거른다.
const statuses = [["all", "전체"], ["sent", "연락 완료"], ["draft", "초안"], ["skipped", "제외"], ["required", "기록 없음"]] as const;
const statusLabel = (status: string, label: string) => status === "required" ? "기록 없음" : status === "draft" ? "초안" : label;

export function FeedbackPage(props: Props) {
  const { canReadStudents, canWrite, semesters, targets, entries, isLoading, error, onRetry } = props;
  const [view, setView] = useState<View>("feedback");
  const [reportPending, setReportPending] = useState(false);
  const [revision, setRevision] = useState(0);
  const [semester, setSemester] = useState("");
  const [phase, setPhase] = useState<FeedbackPhase>("beginning");
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const { confirmDiscard } = useDiscardConfirmation();
  const semesterId = semester || semesters.find((item) => item.status === "current")?.id || semesters[0]?.id;
  const scoped = targets.filter((target) => target.semester.id === semesterId && (view === "report" || workflowOpen(target) || !!target.phases.find((item) => item.phase === phase)?.feedbackId) && `${target.student.name} ${target.course.name} ${target.instructor?.name ?? ""}`.includes(search.trim()));
  const filtered = scoped.filter((target) => view === "report" || status === "all" || target.phases.find((item) => item.phase === phase)?.status === status);
  const target = filtered.find((item) => item.enrollmentId === selected) ?? filtered[0];
  const slot = target?.phases.find((item) => item.phase === phase);
  const entry = target && entries.find((item) => item.enrollmentId === target.enrollmentId && item.semester.id === target.semester.id && item.phase === phase);
  const pending = props.isWorkflowPending || reportPending;
  const change = (action: () => void) => { if (!pending) confirmDiscard(() => { setRevision((value) => value + 1); action(); }); };
  const phaseLabel = phases.find((item) => item.value === phase)?.label ?? "";

  if (isLoading && !targets.length) return <LoadingSkeleton label="피드백을 불러오는 중" />;
  if (error) return <section className="section-panel" role="alert"><p>피드백을 불러오지 못했습니다.</p><button className="ghost-button" onClick={onRetry} type="button">다시 불러오기</button></section>;
  return <section className={styles.page} data-testid="feedback-page" aria-busy={pending || isLoading}>
    {canWrite && <PageTabs id="feedback-view" ariaLabel="피드백 화면" controls="feedback-view-panel" options={views} value={view} onChange={(next) => change(() => { setView(next); setSelected(null); })} />}
    <div className={styles.view} id="feedback-view-panel" role={canWrite ? "tabpanel" : undefined} aria-labelledby={canWrite ? `feedback-view-${view}-tab` : undefined}>
      <div className={styles.toolbar}>
        <FormField label="학기"><SelectControl aria-label="피드백 학기" disabled={pending} value={semesterId ?? ""} onChange={(event) => change(() => { setSemester(event.target.value); setSelected(null); })}>{semesters.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</SelectControl></FormField>
        <SegmentedControl ariaLabel={view === "feedback" ? "피드백 단계" : "리포트 유형"} options={phases} value={phase} onChange={(value) => change(() => { setPhase(value); if (view === "feedback") setSelected(null); })} />
      </div>
      {view === "notice" && canWrite && semesterId ? <ReportNoticePanel key={`${semesterId}:${phase}`} access={props.reportNotices} semesterId={semesterId} semesterName={semesters.find((item) => item.id === semesterId)?.name ?? ""} phase={wirePhase[phase]} phaseLabel={phaseLabel} canIssue={props.isAdmin} /> : <div className={styles.layout}>
        <aside className={`section-panel ${styles.list}`} aria-label="피드백 대상">
          <FormField label="대상 검색"><TextInput aria-label="피드백 대상 검색" disabled={pending} value={search} onChange={(event) => change(() => setSearch(event.target.value))} placeholder="학생, 과정, 강사 검색" /></FormField>
          {view === "feedback" && <div className={styles.filters}>{statuses.map(([value, label]) => <button key={value} disabled={pending} aria-pressed={status === value} onClick={() => change(() => setStatus(value))} type="button">{label} {scoped.filter((item) => value === "all" || item.phases.find((part) => part.phase === phase)?.status === value).length}</button>)}</div>}
          <div className={styles.rows}>{filtered.map((item) => { const part = item.phases.find((row) => row.phase === phase); return <button key={item.enrollmentId} disabled={pending} aria-pressed={target?.enrollmentId === item.enrollmentId} onClick={() => change(() => setSelected(item.enrollmentId))} type="button"><span><strong>{item.student.name}</strong><small>{item.course.name} · {item.instructor?.name ?? "미배정"}</small></span>{view === "feedback" && part && <em>{statusLabel(part.status, part.statusLabel)}</em>}</button>; })}</div>
          {!filtered.length && <p role="status">조건에 맞는 피드백 대상이 없습니다.</p>}
        </aside>
        <div className={styles.workspace} data-testid="feedback-workspace">
          {view === "report" && target && canWrite ? <PortalReportWorkspace key={`${target.enrollmentId}:${target.semester.id}:${phase}:${revision}`} target={target} phase={wirePhase[phase]} access={props.portalReports} canReview={props.canReviewReports} onPending={setReportPending} renderAssist={props.reportAssist ? slot => <ReportDraftAssistant assist={props.reportAssist} slot={slot} /> : undefined} />
            : target && slot ? canWrite && workflowOpen(target) && !(slot.status === "sent" && !entry) ? <FeedbackWorkflowDetail isAdmin={props.isAdmin} onReadWorkflow={props.onReadWorkflow} onMutateWorkflow={props.onMutateWorkflow} canReadStudents={canReadStudents} key={`${target.semester.id}:${target.enrollmentId}:${phase}:${revision}`} target={target} phase={phase} entry={entry} />
              : <FeedbackHistoryArticle canReadStudents={canReadStudents} entry={entry} phase={phase} target={target} />
            : <article className="section-panel"><h2>학기 피드백</h2><p>학기와 검색 조건을 확인해 주세요.</p></article>}
        </div>
      </div>}
    </div>
  </section>;
}
