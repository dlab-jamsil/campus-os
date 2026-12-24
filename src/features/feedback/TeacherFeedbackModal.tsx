import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { useEffect, useRef, useState } from "react";
import type {
  FeedbackDelivery,
  FeedbackDeliveryState,
  FeedbackPhase,
  FeedbackTarget,
  TermFeedback,
} from "../../entities/feedback/api/feedback-mapper";
import { FeedbackSmsRetiredError } from "../../entities/feedback/feedback-retired";
import { FeedbackVersionConflictError } from "../../entities/feedback/feedback-conflict";
import { isApiError } from "../../shared/api/api-error";
import { parseApiErrorDto } from "../../shared/api/wire-contract";
import { Modal } from "../../shared/ui/Modal";
import styles from "./TeacherFeedbackModal.module.css";

type DraftInput = {
  target: FeedbackTarget;
  phase: FeedbackPhase;
  body: string;
  version: number | null;
};
type SendResult = { feedback: TermFeedback; delivery: FeedbackDelivery };

const isMissingRecipient = (cause: unknown) => {
  if (!isApiError(cause) || cause.status !== 422) return false;
  try {
    return parseApiErrorDto(cause.details).code === "FEEDBACK_RECIPIENT_NOT_FOUND";
  } catch {
    return false;
  }
};

const errorMessage = (cause: unknown, action: "저장" | "전송") => {
  if (cause instanceof FeedbackSmsRetiredError) return cause.message;
  if (isApiError(cause)) {
    if (cause.status === 403) return `이 피드백을 ${action}할 권한이 없습니다. 권한을 확인한 뒤 다시 시도해 주세요.`;
    if (cause.status === 400 || cause.status === 422 || cause.kind === "validation") return `입력한 내용을 ${action}하지 못했습니다. 내용을 확인한 뒤 다시 시도해 주세요.`;
    if (cause.kind === "network" || cause.kind === "timeout") return `네트워크 문제로 ${action}하지 못했습니다. 연결을 확인한 뒤 다시 시도해 주세요.`;
  }
  return `피드백을 ${action}하지 못했습니다. 잠시 후 다시 시도해 주세요.`;
};
const deliveryMessage = (delivery?: FeedbackDeliveryState) => delivery?.status === "pending" ? "보호자 전송을 처리하고 있습니다. 결과가 확정될 때까지 다시 전송할 수 없습니다." : delivery?.status === "unknown" ? "전송 결과를 확인할 수 없습니다. 성공으로 처리하지 않았으며 관리자 확인이 필요합니다." : delivery?.status === "failed" ? delivery.retryable ? "전송에 실패했습니다. 다시 시도할 수 있습니다." : "전송에 실패했습니다. 재시도할 수 없어 관리자 확인이 필요합니다." : "";

export function TeacherFeedbackModal({ delivery, entry, isSaving, isSending, onClose, onSaveDraft, onSend, phase, target }: {
  delivery?: FeedbackDeliveryState;
  entry?: TermFeedback;
  isSaving: boolean;
  isSending: boolean;
  onClose: () => void;
  onSaveDraft: (input: DraftInput) => Promise<TermFeedback>;
  onSend: (entry: TermFeedback) => Promise<SendResult>;
  phase: FeedbackPhase;
  target: FeedbackTarget;
}) {
  const [body, setBody] = useState(entry?.body ?? "");
  const { confirmDiscard } = useUnsavedChanges(body !== (entry?.body ?? ""));
  const [conflict, setConflict] = useState<TermFeedback | null>(null);
  const [commandError, setCommandError] = useState("");
  const [missingRecipient, setMissingRecipient] = useState(false);
  const saved = entry?.status === "draft" && entry.body === body.trim();
  const mountedRef = useRef(true);
  useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; }; }, []);
  const synchronizedBody = useRef(entry?.body ?? "");
  useEffect(() => {
    const previous = synchronizedBody.current;
    const savedBody = entry?.body ?? "";
    setBody((draft) => draft === previous ? savedBody : draft);
    synchronizedBody.current = savedBody;
  }, [entry?.body]);

  const save = async () => {
    setCommandError("");
    setMissingRecipient(false);
    try { const saved = await onSaveDraft({ target, phase, body: body.trim(), version: entry?.version ?? null }); setConflict(null); return saved; }
    catch (cause) { if (cause instanceof FeedbackVersionConflictError) { if (cause.latest) setConflict(cause.latest); else setCommandError("최신 피드백을 불러오지 못했습니다. 다시 시도해 주세요."); } else setCommandError(errorMessage(cause, "저장")); return null; }
  };
  const send = async () => {
    setCommandError("");
    setMissingRecipient(false);
    let draft = entry;
    if (!draft || draft.body !== body.trim()) draft = await save() ?? undefined;
    if (!draft) return;
    try {
      const result = await onSend(draft);
      if (result.delivery.status === "sent" && mountedRef.current) onClose();
    } catch (cause) {
      if (cause instanceof FeedbackVersionConflictError) {
        if (cause.latest) setConflict(cause.latest);
        else setCommandError("최신 피드백을 불러오지 못했습니다. 다시 시도해 주세요.");
        return;
      }
      if (isMissingRecipient(cause)) setMissingRecipient(true);
      else setCommandError(errorMessage(cause, "전송"));
    }
  };
  const deliveryNotice = deliveryMessage(delivery);
  const deliveryBlocksSend = delivery?.status === "pending" || delivery?.status === "unknown" || delivery?.status === "sent" || (delivery?.status === "failed" && !delivery.retryable);
  const locksBody = entry?.status === "sent" || target.phases.find((slot) => slot.phase === phase)?.status === "skipped";

  return (
    <Modal ariaLabel={`${target.student.name} ${target.phases.find((item) => item.phase === phase)?.phaseLabel ?? "피드백"}`} className={styles.modal} eyebrow={`${target.semester.name} · ${target.phases.find((item) => item.phase === phase)?.phaseLabel}`} dismissible={!isSaving && !isSending} onClose={() => confirmDiscard(onClose)} title={`${target.student.name} 보호자 피드백`}>
      <div className={styles.context}><div><span>수강 과정</span><strong>{target.course.name}</strong></div><div><span>{entry ? "작성 강사" : "담당 강사"}</span><strong>{entry?.author.name ?? target.instructor?.name ?? "미배정"}</strong></div></div>
      {entry?.status === "sent" && <p className={styles.notice}>이 피드백은 {entry.author.name} 강사가 전송한 이력입니다.</p>}
      {conflict && <div className={styles.conflict} role="alert"><strong>서버에 더 최신 내용이 있습니다.</strong><p>{conflict.body}</p><button onClick={() => { setBody(conflict.body); setConflict(null); }} type="button">최신 내용 불러오기</button></div>}
      {deliveryNotice && <p className={styles.warning} role="status">{deliveryNotice}</p>}
      {missingRecipient && <p className={styles.error} role="alert">대표 보호자 연락처가 없어 보내지 못했어요. 데스크에 등록을 요청한 뒤 다시 전송해 주세요.{saved && " 작성한 내용은 저장돼 있어요."}</p>}
      {commandError && <p className={styles.error} role="alert">{commandError}</p>}
      {target.phases.find((slot) => slot.phase === phase)?.status === "skipped" && <p>제외된 단계입니다. 학기 피드백 화면에서 제외 사유를 확인하거나 복원해 주세요.</p>}
      <textarea aria-label="피드백 내용" autoFocus className={styles.body} disabled={locksBody || isSaving || isSending} onChange={(event) => setBody(event.target.value)} placeholder="적응 상태, 강점과 다음 수업 계획을 작성하세요." rows={8} value={body} />
      <div className={styles.actions}><button className="ghost-button" disabled={!body.trim() || isSaving || isSending || locksBody} onClick={() => void save().then((saved) => { if (saved) onClose(); })} type="button">임시저장</button><button className="primary-button" disabled={!body.trim() || isSaving || isSending || locksBody || deliveryBlocksSend} onClick={() => void send()} type="button">{delivery?.status === "failed" && delivery.retryable ? "전송 다시 시도" : "보호자에게 전송"}</button></div>
    </Modal>
  );
}
