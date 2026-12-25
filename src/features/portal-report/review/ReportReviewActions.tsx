import { useEffect, useId, useRef, useState } from "react";
import { reportRequestError } from "../../../entities/portal-report/block-content";
import type { PortalReport, PortalReportAccess, ReportScope } from "../../../entities/portal-report/models";
import type { ReviewDecision } from "../../../entities/portal-report/review-models";
import { DraftCancelButton, DraftModal } from "../../../shared/ui/DraftModal";
import { FormField, TextareaControl } from "../../../shared/ui/FormControls";
import styles from "./ReportReviewActions.module.css";

export type ReviewOutcome = { report: PortalReport | null; tone: "notice" | "error"; message: string };
type Props = {
  scope: ReportScope;
  studentName: string;
  phaseLabel: string;
  report: Pick<PortalReport, "status" | "version" | "reviewRequired">;
  access: Pick<PortalReportAccess, "submit" | "review" | "load">;
  /** Admins approve and reject. Teachers only request a review. */
  canReview: boolean;
  dirty: boolean;
  disabled: boolean;
  onPending: (pending: boolean) => void;
  /** Locks the editor until the command and any 409 reload finish. */
  onLock: (pending: boolean) => void;
  onResult: (outcome: ReviewOutcome) => void;
};

const maxComment = 1000;
const conflictMessages: Record<string, string> = {
  PORTAL_REPORT_INVALID_STATUS: "리포트 상태가 바뀌어 처리하지 못했어요. 최신 상태를 불러왔어요. 상태를 확인한 뒤 다시 시도해 주세요.",
};
const conflictMessage = "다른 곳에서 먼저 바뀐 리포트가 있어 처리하지 않았어요. 최신 상태를 불러왔어요. 확인한 뒤 다시 시도해 주세요.";

/** Review request, approval and rejection. Success is shown only after the server answers with the new status. */
export function ReportReviewActions({ scope, studentName, phaseLabel, report, access, canReview, dirty, disabled, onPending, onLock, onResult }: Props) {
  const [busy, setBusy] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [comment, setComment] = useState("");
  const [rejectError, setRejectError] = useState("");
  const commentId = useId();
  const commentRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { onPending(busy); }, [busy, onPending]);
  useEffect(() => () => onPending(false), [onPending]);

  const send = async (request: () => Promise<PortalReport>, success: string) => {
    setBusy(true); onLock(true);
    try { onResult({ report: await request(), tone: "notice", message: success }); return true; }
    catch (cause) {
      const failure = reportRequestError(cause);
      if (failure.code === "PORTAL_REPORT_REVIEW_COMMENT_REQUIRED") { setRejectError("반려 사유를 적어 주세요."); return false; }
      if (failure.status === 409) {
        let latest: PortalReport | null = null;
        try { latest = await access.load(scope); } catch { /* the message below still tells the writer to reload */ }
        onResult({ report: latest, tone: "error", message: latest ? conflictMessages[failure.code] ?? conflictMessage : "최신 리포트를 읽지 못했어요. 화면을 새로 고친 뒤 다시 시도해 주세요." });
        return true;
      }
      const message = failure.status === 403 ? "이 리포트를 검토할 권한이 없어요." : failure.status === 404 ? "담당 수강의 리포트만 처리할 수 있어요." : "요청을 완료하지 못했어요. 잠시 뒤 다시 시도해 주세요.";
      if (rejecting) { setRejectError(message); return false; }
      onResult({ report: null, tone: "error", message });
      return true;
    } finally { setBusy(false); onLock(false); }
  };
  const review = (decision: ReviewDecision, success: string) => send(() => access.review(scope, report.version, decision), success);
  const reject = async () => {
    const reason = comment.trim();
    if (!reason) { setRejectError("반려 사유를 적어 주세요."); return; }
    setRejectError("");
    if (await review({ decision: "REQUEST_CHANGES", comment: reason }, `${studentName} ${phaseLabel} 리포트를 반려했어요. 강사에게 사유가 보여요.`)) { setRejecting(false); setComment(""); }
  };

  const off = disabled || busy || dirty;
  const canSubmit = !canReview && report.status === "DRAFT";
  const canApprove = canReview && (report.status === "DRAFT" || report.status === "SUBMITTED");
  const canReject = canReview && (report.status === "SUBMITTED" || report.status === "REVIEWED");
  if (!canSubmit && !canApprove && !canReject) return null;
  return <>
    {canSubmit && <button type="button" className="ghost-button" disabled={off} onClick={() => void send(() => access.submit(scope, report.version), report.reviewRequired ? "검토를 요청했어요. 관리자가 승인하면 공개할 수 있어요." : "검토를 요청했어요. 관리자 의견을 기다리는 동안에도 공개할 수 있어요.")}>검토 요청</button>}
    {(canApprove || canReject) && <span className={styles.decision}>
      {canApprove && <button type="button" className="ghost-button" disabled={off} onClick={() => void review({ decision: "APPROVE" }, `${studentName} ${phaseLabel} 리포트를 승인했어요. 이제 공개할 수 있어요.`)}>승인</button>}
      {canReject && <button type="button" className="ghost-button" disabled={off} onClick={() => { setRejectError(""); setRejecting(true); }}>반려</button>}
    </span>}
    {rejecting && <DraftModal draft={comment} title={`${studentName} ${phaseLabel} 리포트 반려`} dismissible={!busy} onClose={() => { setRejecting(false); setComment(""); }} className={styles.modal} initialFocusRef={commentRef}>
      <form className={styles.form} onSubmit={event => { event.preventDefault(); void reject(); }}>
        <p className={styles.meta}>사유는 작성기 위에 보여요. 보호자에게는 보이지 않아요. 강사가 내용을 고쳐 저장하면 다시 검토를 요청할 수 있어요.</p>
        <FormField label="반려 사유 *">
          <TextareaControl ref={commentRef} id={commentId} required aria-required="true" aria-invalid={!!rejectError || comment.length > maxComment} aria-describedby={rejectError ? `${commentId}-error` : undefined} rows={5} value={comment} disabled={busy} onChange={event => { setComment(event.target.value); setRejectError(""); }} />
        </FormField>
        <small className={styles.count} data-invalid={comment.length > maxComment}>{comment.length}/1,000자</small>
        {rejectError && <p className={styles.error} id={`${commentId}-error`} role="alert">{rejectError}</p>}
        <div className={styles.actions}><DraftCancelButton /><button type="submit" className="primary-button" disabled={busy || !comment.trim() || comment.length > maxComment}>반려하기</button></div>
      </form>
    </DraftModal>}
  </>;
}
