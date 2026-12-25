import { useEffect, useState } from "react";
import { MessageSquareText } from "lucide-react";
import type { FeedbackContact, FeedbackContactChannel, FeedbackPhase, FeedbackSemester, FeedbackTarget, TermFeedback } from "../../entities/feedback/api/feedback-mapper";
import type { FeedbackDeliveryHistory } from "../../entities/feedback/api/feedback-mapper";
import { portalReportStatusLabels, type PortalReport, type PortalReportAccess } from "../../entities/portal-report/models";
import type { StudentDetail } from "../../entities/student/api/student-directory-mapper";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { LoadingSkeleton } from "../../shared/ui/LoadingSkeleton";
import styles from "./StudentFeedbackSection.module.css";
import { FeedbackContactRecorder } from "./FeedbackContactRecorder";

const phaseOptions: { value: FeedbackPhase; label: string }[] = [{ value: "beginning", label: "학기 초" }, { value: "middle", label: "학기 중" }, { value: "ending", label: "학기 마무리" }];
const wirePhase = { beginning: "BEGINNING", middle: "MIDDLE", ending: "ENDING" } as const;
type Guardian = StudentDetail["guardians"][number];
type ReportState = { kind: "idle" | "loading" | "error" } | { kind: "ready"; report: PortalReport | null };

export function StudentFeedbackSection({ canWrite, contactHistory, entries, error, guardians, isLoading, isRecordingContact, messageHistory, onRecordContact, onRetry, semesters, studentId, targets, reportAccess, onOpenReport }: {
  canWrite: boolean; contactHistory: FeedbackContact[]; entries: TermFeedback[]; error: Error | null; guardians: Guardian[]; isLoading: boolean; isRecordingContact: boolean; messageHistory: FeedbackDeliveryHistory[]; onRetry: () => void;
  onRecordContact: (input: { target: FeedbackTarget; phase: FeedbackPhase; channel: FeedbackContactChannel; guardianRelationId?: string; contactedAt: string; note: string; idempotencyKey: string }) => Promise<FeedbackContact>;
  semesters: FeedbackSemester[]; studentId: string; targets: FeedbackTarget[];
  /** 학기 피드백 문자는 리포트로 통합됐다(백엔드 #542). 관리자·담당 강사에게만 리포트 상태와 이동 버튼을 준다. */
  reportAccess?: Pick<PortalReportAccess, "load">; onOpenReport?: (search: string) => void;
}) {
  const studentTargets = targets.filter((target) => target.student.id === studentId);
  const [semesterId, setSemesterId] = useState("");
  const [phase, setPhase] = useState<FeedbackPhase>("beginning");
  const [enrollmentId, setEnrollmentId] = useState("");
  const [mode, setMode] = useState<"report" | "contact">("report");
  const [reportState, setReportState] = useState<ReportState>({ kind: "idle" });
  useEffect(() => { if (semesters.length > 0 && !semesters.some((semester) => semester.id === semesterId)) setSemesterId((semesters.find((semester) => semester.status === "current") ?? semesters[0]).id); }, [semesterId, semesters]);
  const visibleTargets = studentTargets.filter((target) => target.semester.id === semesterId);
  const writableTargets = visibleTargets.filter((target) => target.enrollmentStatus === "enrolled" || target.enrollmentStatus === "paused");
  useEffect(() => { if (!writableTargets.some((target) => target.enrollmentId === enrollmentId)) setEnrollmentId(writableTargets[0]?.enrollmentId ?? ""); }, [enrollmentId, writableTargets]);
  const target = writableTargets.find((item) => item.enrollmentId === enrollmentId) ?? null;
  const phaseEligibility = target?.phases.find((item) => item.phase === phase);
  const phaseExcluded = phaseEligibility?.eligible === false;
  const visibleEntries = entries.filter((entry) => entry.semester.id === semesterId && visibleTargets.some((item) => item.enrollmentId === entry.enrollmentId));
  const persistedMessages = messageHistory.filter((delivery) => visibleEntries.some((entry) => entry.id === delivery.feedbackId));
  const entriesWithoutDelivery = visibleEntries.filter((entry) => !persistedMessages.some((delivery) => delivery.feedbackId === entry.id));
  useEffect(() => {
    if (!reportAccess || !onOpenReport || !target) { setReportState({ kind: "idle" }); return; }
    let active = true;
    setReportState({ kind: "loading" });
    reportAccess.load({ enrollmentId: target.enrollmentId, semesterId: target.semester.id, studentId: target.student.id, phase: wirePhase[phase] })
      .then(report => { if (active) setReportState({ kind: "ready", report }); }).catch(() => { if (active) setReportState({ kind: "error" }); });
    return () => { active = false; };
  }, [reportAccess, onOpenReport, target?.enrollmentId, target?.semester.id, target?.student.id, phase]);
  const phaseLabel = phaseOptions.find((item) => item.value === phase)?.label ?? "";
  const openReport = () => target && onOpenReport?.(`?${new URLSearchParams({ view: "report", semester: target.semester.id, phase: wirePhase[phase], enrollment: target.enrollmentId })}`);

  return <article className={`section-panel ${styles.panel}`}>
    <div className={styles.heading}><div><h3>보호자 연락과 피드백</h3></div><label><span>학기</span><select aria-label="학생 피드백 학기" onChange={(event) => setSemesterId(event.target.value)} value={semesterId}>{semesters.map((semester) => <option key={semester.id} value={semester.id}>{semester.name} · {semester.statusLabel}</option>)}</select></label></div>
    <div className={styles.phases} aria-label="학생 피드백 단계">{phaseOptions.map((item) => <button aria-pressed={phase === item.value} className={phase === item.value ? styles.active : ""} key={item.value} onClick={() => setPhase(item.value)} type="button">{item.label}</button>)}</div>
    {writableTargets.length > 1 && <div className={styles.courses} aria-label="피드백 수강 과정">{writableTargets.map((item) => <button aria-pressed={item.enrollmentId === enrollmentId} key={item.enrollmentId} onClick={() => setEnrollmentId(item.enrollmentId)} type="button">{item.course.name}</button>)}</div>}
    <div className={styles.modes} aria-label="피드백 기록 방법"><button aria-pressed={mode === "report"} onClick={() => setMode("report")} type="button">리포트와 지난 문자</button><button aria-pressed={mode === "contact"} onClick={() => setMode("contact")} type="button">별도 연락 기록</button></div>
    {isLoading ? <LoadingSkeleton label="피드백을 불러오는 중" rows={3} /> : error ? <div className="empty-state"><strong>피드백을 불러오지 못했습니다.</strong><button className="ghost-button" onClick={onRetry} type="button">다시 불러오기</button></div> : <>
      {mode === "report" && <>{target && <div className={styles.report} aria-label={`${target.course.name} ${phaseLabel} 리포트`} role="group">
        <div className={styles.reportLine}><strong>{target.course.name} · {phaseLabel} 리포트</strong>{reportState.kind === "ready" && <StatusBadge status={reportState.report ? portalReportStatusLabels[reportState.report.status] : "작성 전"} tone={reportState.report?.status === "CHANGES_REQUESTED" ? "action" : reportState.report?.status === "PUBLISHED" || reportState.report?.status === "REVIEWED" ? "done" : reportState.report ? "progress" : "warn"} />}</div>
        {phaseEligibility?.dueDate && <small>예정일 {phaseEligibility.dueDate}</small>}
        {phaseExcluded && <p role="status">휴원 또는 수강 기간에 따라 이 단계는 대상에서 제외됩니다. 기존 기록은 그대로 남습니다.</p>}
        {reportState.kind === "error" && <p className={styles.error} role="alert">리포트 상태를 불러오지 못했어요. 리포트 화면에서 확인해 주세요.</p>}
        <p>학기 피드백 문자는 학기별 리포트로 바뀌었어요. 리포트를 공개한 뒤 리포트 안내로 보호자에게 알려 주세요.</p>
        {onOpenReport ? <div className={styles.actions}><button className="primary-button" type="button" onClick={openReport}>{reportState.kind === "ready" && !reportState.report ? "리포트 작성" : "리포트 열기"}</button></div> : <small>리포트는 관리자와 담당 강사가 작성해요.</small>}
      </div>}
      <div className={styles.history} aria-label="지난 피드백 문자">{persistedMessages.length === 0 && entriesWithoutDelivery.length === 0 ? <div className="empty-state">이 학기에 보낸 피드백 문자가 없습니다.</div> : <>
        {[...persistedMessages].reverse().map((delivery) => <article className={delivery.status === "sent" ? styles.sent : styles.draft} key={`delivery-${delivery.id}`}><div><MessageSquareText size={15} /><strong>보호자 문자</strong><StatusBadge status={delivery.statusLabel} /></div><p>{delivery.content}</p><small>{delivery.recipientPhone} · {new Date(delivery.sentAt ?? delivery.createdAt).toLocaleString("ko-KR")}{delivery.failureReason ? ` · ${delivery.failureReason}` : ""}</small></article>)}
        {[...entriesWithoutDelivery].sort((a, b) => a.authoredAt.localeCompare(b.authoredAt)).map((entry) => <article className={entry.status === "sent" ? styles.sent : styles.draft} key={entry.id}><div><MessageSquareText size={15} /><strong>{entry.phaseLabel} · {entry.course.name}</strong><StatusBadge status={entry.statusLabel} /></div><p>{entry.body}</p><small>{entry.author.name} · {new Date(entry.sentAt ?? entry.authoredAt).toLocaleString("ko-KR")}</small></article>)}
      </>}</div>
      </>}
      {mode === "contact" && target && <FeedbackContactRecorder canWrite={canWrite && !phaseExcluded} guardians={guardians} history={contactHistory} isPending={isRecordingContact} onRecord={onRecordContact} phase={phase} target={target} />}
    </>}
  </article>;
}
