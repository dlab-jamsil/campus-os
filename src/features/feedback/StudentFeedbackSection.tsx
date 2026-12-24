import { guardianRole } from "../../entities/guardian/guardian-display";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { useEffect, useRef, useState } from "react";
import { MessageSquareText, Send } from "lucide-react";
import { feedbackDeliveryKey, type FeedbackContact, type FeedbackContactChannel, type FeedbackDelivery, type FeedbackDeliveryState, type FeedbackPhase, type FeedbackSemester, type FeedbackTarget, type TermFeedback } from "../../entities/feedback/api/feedback-mapper";
import type { FeedbackDeliveryHistory } from "../../entities/feedback/api/feedback-mapper";
import { FeedbackSmsRetiredError } from "../../entities/feedback/feedback-retired";
import { FeedbackVersionConflictError } from "../../entities/feedback/feedback-conflict";
import type { StudentDetail } from "../../entities/student/api/student-directory-mapper";
import { isApiError } from "../../shared/api/api-error";
import { parseApiErrorDto } from "../../shared/api/wire-contract";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { LoadingSkeleton } from "../../shared/ui/LoadingSkeleton";
import styles from "./StudentFeedbackSection.module.css";
import { FeedbackContactRecorder } from "./FeedbackContactRecorder";

const phaseOptions: { value: FeedbackPhase; label: string }[] = [{ value: "beginning", label: "학기 초" }, { value: "middle", label: "학기 중" }, { value: "ending", label: "학기 마무리" }];
type SendResult = { feedback: TermFeedback; delivery: FeedbackDelivery };
type Guardian = StudentDetail["guardians"][number];

const commandError = (cause: unknown, action: "저장" | "전송") => {
  if (cause instanceof FeedbackSmsRetiredError) return cause.message;
  if (isApiError(cause)) {
    if (action === "전송" && cause.status === 422) {
      try { if (parseApiErrorDto(cause.details).code === "FEEDBACK_RECIPIENT_NOT_FOUND") return "대표 보호자 연락처가 없습니다. 보호자 정보를 확인해 주세요."; } catch { /* use the generic validation message */ }
    }
    if (cause.status === 403) return `이 피드백을 ${action}할 권한이 없습니다.`;
    if (cause.kind === "network" || cause.kind === "timeout") return `네트워크 문제로 ${action}하지 못했습니다. 다시 시도해 주세요.`;
  }
  return `피드백을 ${action}하지 못했습니다. 잠시 후 다시 시도해 주세요.`;
};
const deliveryMessage = (delivery?: FeedbackDeliveryState) => delivery?.status === "pending" ? "문자 전송을 처리하고 있습니다." : delivery?.status === "unknown" ? "전송 결과를 확인할 수 없습니다. 관리자 확인이 필요합니다." : delivery?.status === "failed" ? delivery.retryable ? "문자 전송에 실패했습니다. 다시 시도할 수 있습니다." : "문자 전송에 실패해 관리자 확인이 필요합니다." : "";

export function StudentFeedbackSection({ canWrite, contactHistory, deliveries, entries, error, guardians, isLoading, isRecordingContact, isSaving, isSending, messageHistory, onRecordContact, onRetry, onSave, onSend, semesters, studentId, targets }: {
  canWrite: boolean; contactHistory: FeedbackContact[]; deliveries: Record<string, FeedbackDeliveryState>; entries: TermFeedback[]; error: Error | null; guardians: Guardian[]; isLoading: boolean; isRecordingContact: boolean; isSaving: boolean; isSending: boolean; messageHistory: FeedbackDeliveryHistory[]; onRetry: () => void;
  onRecordContact: (input: { target: FeedbackTarget; phase: FeedbackPhase; channel: FeedbackContactChannel; guardianRelationId?: string; contactedAt: string; note: string; idempotencyKey: string }) => Promise<FeedbackContact>;
  onSave: (input: { target: FeedbackTarget; phase: FeedbackPhase; body: string; version: number | null }) => Promise<TermFeedback>;
  onSend: (input: TermFeedback | { entry: TermFeedback; guardianRelationId?: string }) => Promise<SendResult>; semesters: FeedbackSemester[]; studentId: string; targets: FeedbackTarget[];
}) {
  const studentTargets = targets.filter((target) => target.student.id === studentId);
  const [semesterId, setSemesterId] = useState("");
  const [phase, setPhase] = useState<FeedbackPhase>("beginning");
  const [enrollmentId, setEnrollmentId] = useState("");
  const [body, setBody] = useState("");
  const [guardianRelationId, setGuardianRelationId] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [mode, setMode] = useState<"message" | "contact">("message");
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
  const currentEntry = target ? visibleEntries.find((entry) => entry.enrollmentId === target.enrollmentId && entry.phase === phase) : undefined;
  const scope = `${semesterId}:${enrollmentId}:${phase}`;
  const synchronized = useRef({ scope, body: "" });
  useEffect(() => {
    const previous = synchronized.current;
    const savedBody = currentEntry?.body ?? "";
    setBody((draft) => previous.scope !== scope || draft === previous.body ? savedBody : draft);
    if (previous.scope !== scope) setErrorMessage("");
    synchronized.current = { scope, body: savedBody };
  }, [currentEntry?.body, scope]);
  // A newly loaded entry is not a local edit while its body is still synchronizing.
  const hasLocalChanges = synchronized.current.scope === scope
    && body !== synchronized.current.body
    && body !== (currentEntry?.body ?? "");
  const { confirmDiscard } = useUnsavedChanges(hasLocalChanges);
  const primaryGuardian = guardians.find((guardian) => guardian.primary) ?? null;
  useEffect(() => { if (!guardians.some((guardian) => guardian.relationId === guardianRelationId)) setGuardianRelationId(primaryGuardian?.relationId ?? guardians[0]?.relationId ?? ""); }, [guardianRelationId, guardians, primaryGuardian?.relationId]);
  const selectedGuardian = guardians.find((guardian) => guardian.relationId === guardianRelationId) ?? null;
  const delivery = currentEntry ? deliveries[feedbackDeliveryKey(currentEntry.id, currentEntry.version)] : undefined;
  const deliveryNotice = deliveryMessage(delivery);
  const deliveryBlocksSend = delivery?.status === "pending" || delivery?.status === "unknown" || delivery?.status === "sent" || (delivery?.status === "failed" && !delivery.retryable);

  const save = async () => {
    if (!target || !body.trim() || phaseExcluded) return null;
    setErrorMessage("");
    try { const saved = await onSave({ target, phase, body: body.trim(), version: currentEntry?.version ?? null }); setBody(saved.body); return saved; }
    catch (cause) {
      if (cause instanceof FeedbackVersionConflictError && cause.latest) { setErrorMessage("다른 사용자가 먼저 저장했습니다. 작성 내용은 유지했습니다. 최신 이력과 비교한 뒤 다시 저장해 주세요."); }
      else setErrorMessage(commandError(cause, "저장"));
      return null;
    }
  };
  const send = async () => {
    if (phaseExcluded) return;
    setErrorMessage("");
    let draft = currentEntry;
    if (!draft || draft.body !== body.trim()) draft = await save() ?? undefined;
    if (!draft) return;
    try { await onSend({ entry: draft, guardianRelationId: selectedGuardian?.relationId }); } catch (cause) { setErrorMessage(commandError(cause, "전송")); }
  };

  return <article className={`section-panel ${styles.panel}`}>
    <div className={styles.heading}><div><h3>보호자 연락과 피드백</h3></div><label><span>학기</span><select disabled={isSaving || isSending} aria-label="학생 피드백 학기" onChange={(event) => { const value = event.target.value; confirmDiscard(() => setSemesterId(value)); }} value={semesterId}>{semesters.map((semester) => <option key={semester.id} value={semester.id}>{semester.name} · {semester.statusLabel}</option>)}</select></label></div>
    <div className={styles.phases} aria-label="학생 피드백 단계">{phaseOptions.map((item) => <button disabled={isSaving || isSending} aria-pressed={phase === item.value} className={phase === item.value ? styles.active : ""} key={item.value} onClick={() => confirmDiscard(() => setPhase(item.value))} type="button">{item.label}</button>)}</div>
    {writableTargets.length > 1 && <div className={styles.courses} aria-label="피드백 수강 과정">{writableTargets.map((item) => <button disabled={isSaving || isSending} aria-pressed={item.enrollmentId === enrollmentId} key={item.enrollmentId} onClick={() => confirmDiscard(() => setEnrollmentId(item.enrollmentId))} type="button">{item.course.name}</button>)}</div>}
    <div className={styles.modes} aria-label="피드백 기록 방법"><button aria-pressed={mode === "message"} onClick={() => setMode("message")} type="button">문자 작성·발송</button><button aria-pressed={mode === "contact"} onClick={() => setMode("contact")} type="button">별도 연락 기록</button></div>
    {isLoading ? <LoadingSkeleton label="피드백을 불러오는 중" rows={3} /> : error ? <div className="empty-state"><strong>피드백을 불러오지 못했습니다.</strong><button className="ghost-button" onClick={onRetry} type="button">다시 불러오기</button></div> : <>
      {mode === "message" && <><div className={styles.guardianPicker} aria-label="문자 수신 보호자">{guardians.length === 0 ? <div className="empty-state">문자를 받을 보호자가 없습니다.</div> : guardians.map((guardian) => <button aria-current={guardian.relationId === guardianRelationId ? "true" : undefined} key={guardian.relationId} onClick={() => setGuardianRelationId(guardian.relationId)} type="button"><div><strong>{guardianRole(guardian)}{guardian.primary ? " · 대표" : ""}</strong><em>{guardian.phone}</em></div></button>)}</div>
      <div className={styles.history} aria-label="문자 발송 내역">{persistedMessages.length === 0 && entriesWithoutDelivery.length === 0 ? <div className="empty-state">이 학기에 저장하거나 전송한 문자가 없습니다.</div> : <>
        {[...persistedMessages].reverse().map((delivery) => <article className={delivery.status === "sent" ? styles.sent : styles.draft} key={`delivery-${delivery.id}`}><div><MessageSquareText size={15} /><strong>보호자 문자</strong><StatusBadge status={delivery.statusLabel} /></div><p>{delivery.content}</p><small>{delivery.recipientPhone} · {new Date(delivery.sentAt ?? delivery.createdAt).toLocaleString("ko-KR")}{delivery.failureReason ? ` · ${delivery.failureReason}` : ""}</small></article>)}
        {[...entriesWithoutDelivery].sort((a, b) => a.authoredAt.localeCompare(b.authoredAt)).map((entry) => <article className={entry.status === "sent" ? styles.sent : styles.draft} key={entry.id}><div><MessageSquareText size={15} /><strong>{entry.phaseLabel} · {entry.course.name}</strong><StatusBadge status={entry.statusLabel} /></div><p>{entry.body}</p><small>{entry.author.name} · {new Date(entry.sentAt ?? entry.authoredAt).toLocaleString("ko-KR")}</small></article>)}
      </>}</div>
      {target && <div className={styles.composer}>
        {phaseEligibility?.dueDate && <p>피드백 예정일 {phaseEligibility.dueDate}</p>}
        {phaseExcluded && <p role="status">휴원 또는 수강 기간에 따라 이 단계는 대상에서 제외됩니다. 기존 기록은 그대로 남습니다.</p>}
        <div className={styles.composeContext}><strong>{target.course.name} · {phaseOptions.find((item) => item.value === phase)?.label}</strong><span>{selectedGuardian ? `${guardianRole(selectedGuardian)} ${selectedGuardian.phone}` : "수신자 미등록"}</span></div>
        {deliveryNotice && <p className={styles.warning} role="status">{deliveryNotice}</p>}
        {errorMessage && <p className={styles.error} role="alert">{errorMessage}</p>}
        <textarea aria-label="피드백 문자 내용" disabled={!canWrite || phaseExcluded || isSaving || isSending || currentEntry?.status === "sent"} onChange={(event) => setBody(event.target.value)} placeholder="보호자에게 보낼 피드백 문자를 작성하세요." rows={5} value={body} />
        <div className={styles.actions}><button className="ghost-button" disabled={!canWrite || phaseExcluded || !body.trim() || isSaving || isSending || currentEntry?.status === "sent"} onClick={() => void save()} type="button">임시저장</button><button className="primary-button" disabled={!canWrite || phaseExcluded || !selectedGuardian || !body.trim() || isSaving || isSending || currentEntry?.status === "sent" || deliveryBlocksSend} onClick={() => void send()} type="button"><Send size={16} /> {delivery?.status === "failed" && delivery.retryable ? "문자 다시 전송" : "문자로 전송"}</button></div>
      </div>}</>}
      {mode === "contact" && target && <FeedbackContactRecorder canWrite={canWrite && !phaseExcluded} guardians={guardians} history={contactHistory} isPending={isRecordingContact} onRecord={onRecordContact} phase={phase} target={target} />}
    </>}
  </article>;
}
