import { PortalReportWorkspace } from "../../features/portal-report/PortalReportWorkspace";
import { ReportNoticePanel } from "../../features/portal-report/ReportNoticePanel";
import { ReportProgressPanel } from "../../features/portal-report/progress/ReportProgressPanel";
import type { ReportReviewAccess } from "../../entities/portal-report/review-models";
import { useSearchParams } from "react-router-dom";
import type { PortalReportAccess } from "../../entities/portal-report/models";
import type { AiAssistAccess } from "../../entities/ai-assist/models";
import { ReportDraftAssistant } from "../../features/ai-assist/ReportDraftAssistant";
import type { ReportNoticeAccess, ReportNoticePhase } from "../../entities/portal-report/notice-models";
import { FeedbackWorkflowDetail, type FeedbackWorkflowActions } from "../../features/feedback/FeedbackWorkflowDetail";
import { FeedbackHistoryArticle } from "../../features/feedback/FeedbackHistoryArticle";
import { useEffect, useRef, useState } from "react";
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
  reportReview: ReportReviewAccess;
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
type View = "progress" | "report" | "notice" | "feedback";
const phases: Array<{ value: FeedbackPhase; label: string }> = [{ value: "beginning", label: "학기 초" }, { value: "middle", label: "학기 중" }, { value: "ending", label: "학기 마무리" }];
const wirePhase: Record<FeedbackPhase, ReportNoticePhase> = { beginning: "BEGINNING", middle: "MIDDLE", ending: "ENDING" };
const views: readonly { value: View; label: string }[] = [{ value: "progress", label: "작성 현황" }, { value: "report", label: "포털 리포트" }, { value: "notice", label: "리포트 안내" }, { value: "feedback", label: "지난 피드백" }];
const phaseOf = (value: string | null): FeedbackPhase | null => phases.find((item) => item.value === value || wirePhase[item.value] === value)?.value ?? null;
type UrlState = Record<"view" | "semester" | "phase" | "enrollment", string | null>;
const urlKeys = ["view", "semester", "phase", "enrollment"] as const;
const readUrl = (params: URLSearchParams): UrlState => ({ view: params.get("view"), semester: params.get("semester"), phase: params.get("phase"), enrollment: params.get("enrollment") });
const sameUrl = (a: UrlState, b: UrlState) => urlKeys.every((key) => a[key] === b[key]);
const workflowOpen = (target: FeedbackTarget) => target.enrollmentStatus === "enrolled" || target.enrollmentStatus === "paused";
// 학기 피드백 문자는 3단계 리포트로 통합되어(백엔드 #542) 이 화면은 지난 기록만 읽는다. 기록이 없는 단계는 `기록 없음`으로 거른다.
const statuses = [["all", "전체"], ["sent", "연락 완료"], ["draft", "초안"], ["skipped", "제외"], ["required", "기록 없음"]] as const;
const statusLabel = (status: string, label: string) => status === "required" ? "기록 없음" : status === "draft" ? "초안" : label;

export function FeedbackPage(props: Props) {
  const { canReadStudents, canWrite, semesters, targets, entries, isLoading, error, onRetry } = props;
  const [params, setParams] = useSearchParams();
  // 탭·학기·유형·수강은 주소에 남겨(`?view=&semester=&phase=&enrollment=`) 새로고침과 뒤로 가기가 지금 보는 리포트를 복원한다.
  // 라우터는 주소 변경을 transition으로 늦게 그리므로 화면은 로컬 상태로 바로 바꾸고, 주소가 바깥에서 바뀌면(뒤로 가기) 그 값을 따른다.
  const [location, setLocation] = useState<UrlState>(() => readUrl(params));
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  // 주소가 바깥에서 바뀌면 그때의 검색어·상태 필터는 복원한 화면과 맞지 않으므로 비운다.
  const locationRef = useRef(location);
  locationRef.current = location;
  useEffect(() => {
    const next = readUrl(params);
    if (sameUrl(locationRef.current, next)) return;
    setLocation(next); setSearch(""); setStatus("all");
  }, [params]);
  const view: View = canWrite ? views.find((item) => item.value === location.view)?.value ?? "progress" : "feedback";
  const semester = location.semester ?? "";
  const phase: FeedbackPhase = phaseOf(location.phase) ?? "beginning";
  const selected = location.enrollment;
  /** 탭 이동과 리포트 열기는 기록을 남겨 뒤로 가기로 돌아오고, 같은 화면 안의 선택은 현재 기록을 바꾼다. */
  const navigate = (patch: Partial<UrlState>, push = false) => {
    setLocation((current) => ({ ...current, ...patch }));
    setParams((current) => {
      const query = new URLSearchParams(current);
      for (const [key, value] of Object.entries(patch)) { if (value) query.set(key, value); else query.delete(key); }
      return query;
    }, { replace: !push });
  };
  const [reportPending, setReportPending] = useState(false);
  const [revision, setRevision] = useState(0);
  const { confirmDiscard } = useDiscardConfirmation();
  const semesterId = (semesters.some((item) => item.id === semester) ? semester : "") || semesters.find((item) => item.status === "current")?.id || semesters[0]?.id;
  const [schedule, setSchedule] = useState<Awaited<ReturnType<ReportReviewAccess["classes"]>>>([]);
  const showClasses = view === "progress" || view === "notice";
  useEffect(() => {
    setSchedule([]);
    if (!showClasses || !semesterId) return;
    const controller = new AbortController();
    props.reportReview.classes(semesterId, controller.signal)
      .then(items => { if (!controller.signal.aborted) setSchedule(items); })
      .catch(() => { /* 수업 시간이 없어도 리포트에 있는 반은 선택할 수 있다. */ });
    return () => controller.abort();
  }, [props.reportReview, semesterId, showClasses]);
  const classInfo = {
    schedule: schedule.filter(item => item.semesterId === semesterId),
    targets: targets.filter(target => target.semester.id === semesterId),
  };
  const inSemester = targets.filter((target) => target.semester.id === semesterId && (view === "report" || workflowOpen(target) || !!target.phases.find((item) => item.phase === phase)?.feedbackId));
  const scoped = inSemester.filter((target) => `${target.student.name} ${target.course.name} ${target.instructor?.name ?? ""}`.includes(search.trim()));
  const filtered = scoped.filter((target) => view === "report" || status === "all" || target.phases.find((item) => item.phase === phase)?.status === status);
  // 주소의 수강이 이 학기 리포트 대상에 없으면 다른 학생을 대신 열지 않고 알린다.
  const requestedMissing = view === "report" && !!selected && !isLoading && !inSemester.some((item) => item.enrollmentId === selected);
  // 주소에 수강이 있으면 검색·상태 필터와 관계없이 그 수강을 연다. 없을 때만 목록의 첫 대상을 연다.
  const target = requestedMissing ? undefined : (selected ? inSemester.find((item) => item.enrollmentId === selected) : undefined) ?? filtered[0];
  const studentList = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const list = studentList.current;
    const active = list?.querySelector<HTMLButtonElement>('button[aria-pressed="true"]');
    if (!list || !active) return;
    const bounds = list.getBoundingClientRect();
    const row = active.getBoundingClientRect();
    if (row.top < bounds.top) list.scrollTop += row.top - bounds.top;
    else if (row.bottom > bounds.bottom) list.scrollTop += row.bottom - bounds.bottom;
  }, [target?.enrollmentId, view, search, status]);
  const openReport = (enrollmentId: string) => change(() => {
    setSearch("");
    navigate({ view: "report", enrollment: enrollmentId, semester: semesterId ?? null, phase: wirePhase[phase] }, true);
  });
  const slot = target?.phases.find((item) => item.phase === phase);
  const entry = target && entries.find((item) => item.enrollmentId === target.enrollmentId && item.semester.id === target.semester.id && item.phase === phase);
  const pending = props.isWorkflowPending || reportPending;
  const change = (action: () => void) => { if (!pending) confirmDiscard(() => { setRevision((value) => value + 1); action(); }); };
  const phaseLabel = phases.find((item) => item.value === phase)?.label ?? "";

  if (isLoading && !targets.length) return <LoadingSkeleton label="피드백을 불러오는 중" />;
  if (error) return <section className="section-panel" role="alert"><p>피드백을 불러오지 못했습니다.</p><button className="ghost-button" onClick={onRetry} type="button">다시 불러오기</button></section>;
  return <section className={styles.page} data-testid="feedback-page" aria-busy={pending || isLoading}>
    {canWrite && <PageTabs id="feedback-view" ariaLabel="피드백 화면" controls="feedback-view-panel" options={views} value={view} onChange={(next) => change(() => navigate({ view: next, enrollment: null }, true))} />}
    <div className={styles.view} id="feedback-view-panel" role={canWrite ? "tabpanel" : undefined} aria-labelledby={canWrite ? `feedback-view-${view}-tab` : undefined}>
      <div className={styles.toolbar}>
        <FormField label="학기"><SelectControl aria-label="피드백 학기" disabled={pending} value={semesterId ?? ""} onChange={(event) => change(() => navigate({ semester: event.target.value, enrollment: null }))}>{semesters.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</SelectControl></FormField>
        <SegmentedControl ariaLabel={view === "feedback" ? "피드백 단계" : "리포트 유형"} options={phases} value={phase} onChange={(value) => change(() => navigate(view === "feedback" ? { phase: wirePhase[value], enrollment: null } : { phase: wirePhase[value] }))} />
      </div>
      {view === "progress" && canWrite && semesterId ? <ReportProgressPanel classInfo={classInfo} key={`${semesterId}:${phase}`} access={props.reportReview} semesterId={semesterId} semesterName={semesters.find((item) => item.id === semesterId)?.name ?? ""} phase={wirePhase[phase]} phaseLabel={phaseLabel} canReview={props.canReviewReports} onOpen={(row) => openReport(row.enrollmentId)} />
        : view === "notice" && canWrite && semesterId ? <ReportNoticePanel classInfo={classInfo} key={`${semesterId}:${phase}`} access={props.reportNotices} semesterId={semesterId} semesterName={semesters.find((item) => item.id === semesterId)?.name ?? ""} phase={wirePhase[phase]} phaseLabel={phaseLabel} canIssue={props.isAdmin} /> : <div className={styles.layout}>
        <aside className={`section-panel ${styles.list}`} aria-label="피드백 대상">
          <FormField label="대상 검색"><TextInput aria-label="피드백 대상 검색" disabled={pending} value={search} onChange={(event) => { const value = event.target.value; change(() => { setSearch(value); if (selected) navigate({ enrollment: null }); }); }} placeholder="학생, 과정, 강사 검색" /></FormField>
          {view === "feedback" && <div className={styles.filters}>{statuses.map(([value, label]) => <button key={value} disabled={pending} aria-pressed={status === value} onClick={() => change(() => setStatus(value))} type="button">{label} {scoped.filter((item) => value === "all" || item.phases.find((part) => part.phase === phase)?.status === value).length}</button>)}</div>}
          <div ref={studentList} className={styles.rows} role="region" aria-label="학생 목록" tabIndex={0}>{filtered.map((item) => { const part = item.phases.find((row) => row.phase === phase); return <button key={item.enrollmentId} disabled={pending} aria-pressed={target?.enrollmentId === item.enrollmentId} onClick={() => change(() => navigate({ enrollment: item.enrollmentId }))} type="button"><span><strong>{item.student.name}</strong><small>{item.course.name} · {item.instructor?.name ?? "미배정"}</small></span>{view === "feedback" && part && <em>{statusLabel(part.status, part.statusLabel)}</em>}</button>; })}</div>
          {!filtered.length && <p role="status">조건에 맞는 피드백 대상이 없습니다.</p>}
        </aside>
        <div className={styles.workspace} data-testid="feedback-workspace">
          {requestedMissing ? <article className="section-panel" role="status"><h2>리포트를 열지 못했어요</h2><p>이 학기·검색 조건의 리포트 대상에 없는 수강이에요. 작성 현황에서 학기와 유형을 확인한 뒤 다시 열어 주세요.</p></article>
            : view === "report" && target && canWrite ? <PortalReportWorkspace key={`${target.enrollmentId}:${target.semester.id}:${phase}:${revision}`} target={target} phase={wirePhase[phase]} access={props.portalReports} canReview={props.canReviewReports} onPending={setReportPending} renderAssist={props.reportAssist ? slot => <ReportDraftAssistant assist={props.reportAssist} slot={slot} /> : undefined} />
            : target && slot ? canWrite && workflowOpen(target) && !(slot.status === "sent" && !entry) ? <FeedbackWorkflowDetail isAdmin={props.isAdmin} onReadWorkflow={props.onReadWorkflow} onMutateWorkflow={props.onMutateWorkflow} canReadStudents={canReadStudents} key={`${target.semester.id}:${target.enrollmentId}:${phase}:${revision}`} target={target} phase={phase} entry={entry} />
              : <FeedbackHistoryArticle canReadStudents={canReadStudents} entry={entry} phase={phase} target={target} />
            : <article className="section-panel"><h2>학기 피드백</h2><p>학기와 검색 조건을 확인해 주세요.</p></article>}
        </div>
      </div>}
    </div>
  </section>;
}
