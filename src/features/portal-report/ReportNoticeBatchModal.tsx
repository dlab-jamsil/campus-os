import { useEffect, useRef, useState } from "react";
import { isApiError } from "../../shared/api/api-error";
import { FormField, TextInput } from "../../shared/ui/FormControls";
import { Modal } from "../../shared/ui/Modal";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { batchItemOutcome, isNoticeReady } from "../../entities/portal-report/notice-labels";
import { defaultReportNoticeTemplate, type ReportNoticeBatchInput, type ReportNoticeBatchResult, type ReportNoticePhase, type ReportNoticeRow } from "../../entities/portal-report/notice-models";
import styles from "./ReportNoticeBatchModal.module.css";

type Props = {
  className: string;
  classId: string;
  semesterId: string;
  semesterName: string;
  phase: ReportNoticePhase;
  phaseLabel: string;
  rows: ReportNoticeRow[];
  canIssue: boolean;
  onSend: (input: ReportNoticeBatchInput) => Promise<ReportNoticeBatchResult>;
  onSent: () => void;
  onClose: () => void;
};

const names = (rows: ReportNoticeRow[]) => rows.length <= 5 ? rows.map(row => row.studentName).join(", ") : `${rows.slice(0, 5).map(row => row.studentName).join(", ")} 외 ${rows.length - 5}명`;
const requestError = (cause: unknown) => {
  if (isApiError(cause)) {
    const details = cause.details;
    const code = details && typeof details === "object" && "code" in details && typeof details.code === "string" ? details.code : "";
    if (code === "PORTAL_REPORT_BATCH_TOO_LARGE") return "한 번에 100명까지 보낼 수 있어요. 학생별로 나눠 보내 주세요.";
    if (cause.status === 404) return "이 반을 찾지 못했어요. 목록을 다시 불러온 뒤 보내 주세요.";
    if (cause.status === 403) return "이 반에 리포트 안내를 보낼 권한이 없어요.";
    if (cause.kind === "network" || cause.kind === "timeout") return "연결하지 못했어요. 인터넷 연결을 확인한 뒤 다시 보내 주세요. 같은 요청으로 다시 보내므로 이미 접수된 보호자에게 두 번 가지 않아요.";
  }
  return "리포트 안내를 보내지 못했어요. 잠시 후 다시 보내 주세요.";
};

export function ReportNoticeBatchModal({ className, classId, semesterId, semesterName, phase, phaseLabel, rows, canIssue, onSend, onSent, onClose }: Props) {
  const ready = rows.filter(isNoticeReady);
  const notified = rows.filter(row => row.published && row.notified).length;
  const unpublished = rows.filter(row => !row.published).length;
  const [expiry, setExpiry] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ReportNoticeBatchResult | null>(null);
  const request = useRef<{ body: string; key: string } | null>(null);
  const sending = useRef(false);
  const cancel = useRef<HTMLButtonElement>(null);
  const outcome = useRef<HTMLDivElement>(null);
  useEffect(() => { if (result) outcome.current?.focus(); }, [result]);
  const expiryTime = new Date(expiry).getTime();
  const expiryValid = !expiry || (Number.isFinite(expiryTime) && expiryTime > Date.now() && expiryTime <= Date.now() + 180 * 86400000);
  const preview = defaultReportNoticeTemplate.replace("{{campus}}", "캠퍼스").replace("{{guardian}}", "보호자").replace("{{student}}", ready[0]?.studentName ?? "학생").replace("{{semester}}", semesterName).replace("{{link}}", "기존에 받으신 링크로 확인해 주세요.");

  const send = async () => {
    if (sending.current || !ready.length || !expiryValid) return;
    sending.current = true; setBusy(true); setError("");
    const body = { semesterId, phase, classId, linkExpiresAt: canIssue && expiry ? new Date(expiry).toISOString() : null };
    const serialized = JSON.stringify(body);
    // 결과를 받지 못한 요청은 같은 키로 다시 보내 서버가 중복 안내를 막게 한다.
    if (request.current?.body !== serialized) request.current = { body: serialized, key: `report-notice-${crypto.randomUUID()}` };
    try {
      const next = await onSend({ ...body, idempotencyKey: request.current.key });
      request.current = null; setResult(next); onSent();
    } catch (cause) { setError(requestError(cause)); }
    finally { sending.current = false; setBusy(false); }
  };

  const outcomes = result?.items.map(item => ({ item, ...batchItemOutcome(item) })) ?? [];
  const count = (kind: string) => outcomes.filter(outcome => outcome.kind === kind).length;
  const [failedCount, unknownCount, pendingCount, sentCount] = [count("failed"), count("unknown"), count("pending"), count("sent")];
  // 확인 필요는 실패로 세지 않는다. 도착했을 수 있어 다시 보내면 중복될 수 있다.
  const resultTitle = !result ? "" : failedCount && !unknownCount && !pendingCount && !sentCount ? "보내지 못했어요"
    : failedCount ? "일부 보호자에게 보내지 못했어요"
    : unknownCount ? "발송 결과를 확인해야 해요"
    : pendingCount ? "리포트 안내를 접수했어요" : sentCount ? "리포트 안내를 보냈어요" : "새로 보낼 보호자가 없었어요";
  return <Modal title={`${className} ${phaseLabel} 리포트 안내`} onClose={onClose} dismissible={!busy} initialFocusRef={cancel} className={styles.modal}>
    {result ? <div className={styles.result} ref={outcome} tabIndex={-1} role="status" aria-label="리포트 안내 결과">
      <strong>{resultTitle}</strong>
      <ul className={styles.counts}>
        <li><span>접수</span><b>{pendingCount + sentCount}명</b></li>
        <li><span>이미 안내</span><b>{result.alreadyNotified}명</b></li>
        <li><span>공개 전</span><b>{result.notPublished}명</b></li>
        <li><span>보내지 못함</span><b>{failedCount}명</b></li>
        {unknownCount > 0 && <li><span>확인 필요</span><b>{unknownCount}명</b></li>}
      </ul>
      {unknownCount > 0 && <p>확인 필요인 학생은 보호자에게 이미 도착했을 수 있어요. 다시 보내지 말고 잠시 뒤 목록을 다시 불러와 안내 상태를 확인해 주세요.</p>}
      {pendingCount > 0 && <p>발송 중인 안내는 차례로 보내져요. 실제 발송 결과는 목록의 안내 상태와 학생별 보내기 창의 이력에서 확인해 주세요.</p>}
      {outcomes.length > 0 && <ul className={styles.failures} aria-label="학생별 결과">{outcomes.map(({ item, label, detail }) => <li key={item.enrollmentId}><span className={styles.failureHead}><strong>{item.studentName}</strong><StatusBadge status={label} /></span>{detail && <span>{detail}</span>}</li>)}</ul>}
      <div className={styles.actions}><button className="primary-button" type="button" onClick={onClose}>닫기</button></div>
    </div> : <div className={styles.body}>
      <dl className={styles.summary}>
        <div><dt>받는 보호자</dt><dd>{ready.length}명</dd></div>
        <div><dt>이미 안내</dt><dd>{notified}명 · 건너뜀</dd></div>
        <div><dt>공개 전</dt><dd>{unpublished}명 · 건너뜀</dd></div>
      </dl>
      {ready.length > 0 ? <p className={styles.recipients}><span>받는 학생</span>{names(ready)}</p> : <p role="status">새로 보낼 보호자가 없어요. 이미 안내했거나 아직 공개하지 않은 리포트예요.</p>}
      {ready.length > 0 && <figure className={styles.preview}><figcaption>안내 문구 예시</figcaption><p>{preview}</p><small>캠퍼스 설정의 리포트 안내 문구로 보내요. 링크 안내 줄은 보호자의 링크 상태에 따라 달라요.</small></figure>}
      {ready.length > 0 && (canIssue ? <div className={styles.expiry}><FormField label="새 링크 만료 일시 (선택)"><TextInput type="datetime-local" value={expiry} disabled={busy} onChange={event => { setExpiry(event.target.value); setError(""); }} aria-invalid={!expiryValid} aria-describedby="report-notice-expiry-hint" /></FormField><small id="report-notice-expiry-hint">{expiryValid ? "비워 두면 유효한 링크가 없는 보호자는 보내지 않고 결과에 표시해요. 정하면 그 학생의 기존 링크를 모두 만료하고 새 링크를 따로 보내요." : "지금부터 180일 이내로 정해 주세요."}</small></div>
        : <p className={styles.hint}>유효한 링크가 없는 보호자에게는 보내지 않아요. 결과에서 확인한 뒤 관리자에게 새 링크 발급을 요청해 주세요.</p>)}
      {ready.length > 0 && <p className={styles.hint}>보내면 문자 비용이 발생해요.</p>}
      {error && <p className={styles.error} role="alert">{error}</p>}
      <div className={styles.actions}>
        <button ref={cancel} className="ghost-button" type="button" disabled={busy} onClick={onClose}>취소</button>
        <button className="primary-button" type="button" disabled={busy || !ready.length || !expiryValid} onClick={() => void send()}>{busy ? "보내는 중…" : error ? "다시 보내기" : `${ready.length}명에게 보내기`}</button>
      </div>
    </div>}
  </Modal>;
}
