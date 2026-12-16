import { Pencil } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { Link } from "react-router-dom";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { useEffect, useRef, useState } from "react";
import type {
  FeedbackDelivery,
  FeedbackDeliveryState,
  FeedbackPhase,
  FeedbackTarget,
  TermFeedback,
} from "../../entities/feedback/api/feedback-mapper";
import { FeedbackVersionConflictError } from "../../entities/feedback/feedback-conflict";
import { isApiError } from "../../shared/api/api-error";
import { parseApiErrorDto } from "../../shared/api/wire-contract";

import styles from "./FeedbackEditor.module.css";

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
  if (action === "전송" && isMissingRecipient(cause)) {
    return "대표 보호자 연락처가 없습니다. 학생 상세에서 대표 보호자와 연락처를 등록한 뒤 다시 시도해 주세요.";
  }
  if (isApiError(cause)) {
    if (cause.status === 403) return `이 피드백을 ${action}할 권한이 없습니다. 권한을 확인한 뒤 다시 시도해 주세요.`;
    if (cause.status === 400 || cause.status === 422 || cause.kind === "validation") return `입력한 내용을 ${action}하지 못했습니다. 내용을 확인한 뒤 다시 시도해 주세요.`;
    if (cause.kind === "network" || cause.kind === "timeout") return `네트워크 문제로 ${action}하지 못했습니다. 연결을 확인한 뒤 다시 시도해 주세요.`;
  }
  return `피드백을 ${action}하지 못했습니다. 잠시 후 다시 시도해 주세요.`;
};
const deliveryMessage = (delivery?: FeedbackDeliveryState) => delivery?.status === "pending" ? "보호자 전송을 처리하고 있습니다. 결과가 확정될 때까지 다시 전송할 수 없습니다." : delivery?.status === "unknown" ? "전송 결과를 확인할 수 없습니다. 성공으로 처리하지 않았으며 관리자 확인이 필요합니다." : delivery?.status === "failed" ? delivery.retryable ? "전송에 실패했습니다. 다시 시도할 수 있습니다." : "전송에 실패했습니다. 재시도할 수 없어 관리자 확인이 필요합니다." : "";

export function FeedbackEditor({ canReadStudents, delivery, entry, isSaving, isSending, onSaveDraft, onSend, phase, target, onEditingChange }: {
  onEditingChange?: (editing: boolean) => void;
  canReadStudents: boolean;
  delivery?: FeedbackDeliveryState;
  entry?: TermFeedback;
  isSaving: boolean;
  isSending: boolean;
  onSaveDraft: (input: DraftInput) => Promise<TermFeedback>;
  onSend: (entry: TermFeedback) => Promise<SendResult>;
  phase: FeedbackPhase;
  target: FeedbackTarget;
}) {
  const [editing, setEditing] = useState(false);
  useEffect(() => { onEditingChange?.(editing); }, [editing, onEditingChange]);
  const [body, setBody] = useState(entry?.body ?? "");
  const { confirmDiscard } = useUnsavedChanges(body !== (entry?.body ?? ""));
  const [conflict, setConflict] = useState<TermFeedback | null>(null);
  const [commandError, setCommandError] = useState("");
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
    try { const saved = await onSaveDraft({ target, phase, body: body.trim(), version: entry?.version ?? null }); setBody(saved.body); setConflict(null); return saved; }
    catch (cause) { if (cause instanceof FeedbackVersionConflictError) { if (cause.latest) setConflict(cause.latest); else setCommandError("최신 피드백을 불러오지 못했습니다. 다시 시도해 주세요."); } else setCommandError(errorMessage(cause, "저장")); return null; }
  };
  const send = async () => {
    setCommandError("");
    let draft = entry;
    if (!draft || draft.body !== body.trim()) draft = await save() ?? undefined;
    if (!draft) return;
    try {
      const result = await onSend(draft);
      if (result.delivery.status === "sent" && mountedRef.current) setEditing(false);
    } catch (cause) { if (cause instanceof FeedbackVersionConflictError) { if (cause.latest) setConflict(cause.latest); else setCommandError("최신 피드백을 불러오지 못했습니다. 다시 시도해 주세요."); } else setCommandError(errorMessage(cause, "전송")); }
  };
  const deliveryNotice = deliveryMessage(delivery);
  const deliveryBlocksSend = delivery?.status === "pending" || delivery?.status === "unknown" || delivery?.status === "sent" || (delivery?.status === "failed" && !delivery.retryable);
  const locksBody = entry?.status === "sent";

  return (
    <article className={styles.panel} aria-label="피드백 상세">
      <header className={styles.heading}><div><h2>{canReadStudents ? <Link className={styles.profileLink} to={`/students?student=${encodeURIComponent(target.student.id)}&view=profile`}>{target.student.name}</Link> : target.student.name} · {target.phases.find((item) => item.phase === phase)?.phaseLabel}</h2><p>{target.semester.name}</p></div>{!editing && !locksBody && <button className="ghost-button" onClick={() => setEditing(true)} type="button">{entry?.body.trim() ? "피드백 편집" : "피드백 작성"}</button>}</header>
      <div className={styles.context}><div><span>수강 과정</span><strong>{target.course.name}</strong></div><div><span>{entry ? "작성 강사" : "담당 강사"}</span><strong>{entry?.author.name ?? target.instructor?.name ?? "미배정"}</strong></div></div>
      {entry?.status === "sent" && <p className={styles.notice}>이 피드백은 {entry.author.name} 강사가 전송한 이력입니다.</p>}
      {conflict && <div className={styles.conflict} role="alert"><strong>서버에 더 최신 내용이 있습니다.</strong><p>{conflict.body}</p><button onClick={() => { setBody(conflict.body); setConflict(null); }} type="button">최신 내용 불러오기</button></div>}
      {deliveryNotice && <p className={styles.warning} role="status">{deliveryNotice}</p>}
      {commandError && <p className={styles.error} role="alert">{commandError}</p>}
      {editing ? <textarea aria-label="피드백 내용" autoFocus className={styles.body} disabled={locksBody || isSaving || isSending} onChange={(event) => setBody(event.target.value)} placeholder="적응 상태, 강점과 다음 수업 계획을 작성하세요." rows={8} value={body} /> : <div className={styles.readBody}>{entry?.body || "아직 작성한 피드백이 없습니다."}</div>}
      {editing && <div className={styles.actions}><button className="ghost-button" disabled={isSaving || isSending} onClick={() => confirmDiscard(() => { setBody(entry?.body ?? ""); setEditing(false); })} type="button">취소</button><button className="ghost-button" disabled={!body.trim() || isSaving || isSending || locksBody} onClick={() => void save().then((saved) => { if (saved) setEditing(false); })} type="button">임시저장</button><button className="primary-button button-brand" disabled={!body.trim() || isSaving || isSending || entry?.status === "sent" || deliveryBlocksSend} onClick={() => void send()} type="button">{delivery?.status === "failed" && delivery.retryable ? "전송 다시 시도" : "보호자에게 전송"}</button></div>}
    </article>
  );
}
