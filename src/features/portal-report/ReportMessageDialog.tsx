import { templateVariableNames, hasReportLink, hasRetiredBinding } from "../../entities/messages/message-template-variables";
import { useEffect, useRef, useState } from "react";
import type { ReportScope } from "../../entities/portal-report/models";
import type { ReportLinkMessage, ReportMessageAccess, ReportRecipient } from "../../entities/portal-report/link-message-models";
import type { MessageChannelPolicy, MessageTemplate } from "../../entities/messages/message-models";
import { studentGuardianLabel } from "../../entities/guardian/guardian-display";
import { isApiError } from "../../shared/api/api-error";
import { Modal } from "../../shared/ui/Modal";
import styles from "./ReportMessageDialog.module.css";
const usesCode = (item?: MessageTemplate) => item?.content.includes("#{parentCode}") || Object.values(item?.variableBindings ?? {}).includes("PARENT_CODE");
const isReportTemplate = (item: MessageTemplate) => {
  // 학습 내용 미리보기를 연결한 템플릿은 서버가 422 MESSAGE_REPORT_PREVIEW_NOT_ALLOWED로 거절하므로 고르지 못하게 한다.
  if (!item.active || item.channel !== "ALIMTALK" || item.purpose === "ADVERTISING" || hasRetiredBinding(item.variableBindings)) return false;
  if (!usesCode(item)) return hasReportLink(item.content, item.variableBindings) && (item.fallbackContent ? hasReportLink(item.fallbackContent, item.variableBindings) : !!item.alimtalkSendable);
  const fields = new Set(["student", "guardian", "학생이름", "보호자이름", "학기", "수업명", "campus", "parentCode"]);
  return !item.variableBindings?.parentCode && !item.content.includes("#{link}") &&
    templateVariableNames(true, item.content).every((name) => fields.has(name) || !!item.variableBindings?.[name]);
};
const statusLabels = { PENDING: "대기", SENDING: "처리 중", SENT: "접수 완료", FAILED: "실패", UNKNOWN: "확인 필요" };
const errorMessage = (cause: unknown) => {
  if (isApiError(cause) && cause.details && typeof cause.details === "object" && "code" in cause.details && cause.details.code === "MESSAGE_REPORT_PREVIEW_NOT_ALLOWED") return "학습 내용 미리보기를 연결한 템플릿은 리포트 안내에 쓸 수 없어요. 템플릿에서 연결을 바꾸거나 리포트 안내 문자만 보내 주세요.";
  if (isApiError(cause) && cause.details && typeof cause.details === "object" && "code" in cause.details && cause.details.code === "PORTAL_REPORT_LINK_ISSUE_REQUIRES_ADMIN") return "이 보호자에게 새 링크 발급이 필요합니다. 관리자에게 새 링크 발급을 요청해 주세요.";
  return cause instanceof Error ? cause.message : "발송 정보를 확인하지 못했습니다. 다시 시도해 주세요.";
};
export function ReportMessageDialog({ scope, studentName, access, canIssue, onClose }: { scope: ReportScope; studentName: string; access: ReportMessageAccess; canIssue: boolean; onClose: () => void }) {
  const [recipients, setRecipients] = useState<ReportRecipient[]>([]), [history, setHistory] = useState<ReportLinkMessage[]>([]);
  const [templates, setTemplates] = useState<MessageTemplate[]>([]), [templateError, setTemplateError] = useState(false);
  const [recipientId, setRecipientId] = useState(""), [templateId, setTemplateId] = useState("");
  const [policy, setPolicy] = useState<MessageChannelPolicy>("SMS_ONLY");
  const [reissue, setReissue] = useState(false), [expiry, setExpiry] = useState("");
  const [loaded, setLoaded] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(0), [confirm, setConfirm] = useState(false);
  const sending = useRef(false), request = useRef<{ body: string; key: string } | null>(null);
  const { enrollmentId, semesterId, studentId, phase } = scope;
  useEffect(() => {
    let alive = true; setLoaded(false); setError("");
    Promise.all([access.recipients({ enrollmentId, semesterId, studentId, phase }), access.history({ enrollmentId, semesterId, studentId, phase })]).then(([people, messages]) => { if (alive) { setRecipients(people); setHistory(messages); setRecipientId(current => people.some(person => person.guardianRelationId === current) ? current : (people.find(person => person.primary && person.receivable) ?? people.find(person => person.receivable))?.guardianRelationId ?? ""); setLoaded(true); } }).catch(cause => { if (alive) setError(errorMessage(cause)); });
    return () => { alive = false; };
  }, [access, enrollmentId, semesterId, studentId, phase, revision]);
  useEffect(() => {
    let alive = true;
    if (!canIssue) return;
    void access.templates().then(items => { if (alive) { setTemplates(items.filter(isReportTemplate)); setTemplateError(false); } }).catch(() => { if (alive) setTemplateError(true); });
    return () => { alive = false; };
  }, [access, revision, canIssue]);
  const recipient = recipients.find(item => item.guardianRelationId === recipientId);
  const needsLink = Boolean(recipient && (!recipient.existingLinkUsable || reissue));
  const expiryTime = new Date(expiry).getTime();
  const validExpiry = Number.isFinite(expiryTime) && expiryTime > Date.now() && expiryTime <= Date.now() + 180 * 86400000;
  const template = templates.find(item => item.id === templateId);
  const valid = loaded && recipient?.receivable && (!needsLink || (canIssue && validExpiry)) && (!templateId || Boolean(template && (policy === "SMS_ONLY" || template.alimtalkSendable)));
  const run = async (action: () => Promise<void>) => {
    if (sending.current) return; sending.current = true; setBusy(true); setError(""); setNotice("");
    try { await action(); } catch (cause) { setError(errorMessage(cause)); }
    finally { sending.current = false; setBusy(false); }
  };
  const send = async () => {
    if (!valid || !confirm) return;
    const body = { guardianRelationId: recipientId, reissueLink: reissue, linkExpiresAt: needsLink ? new Date(expiry).toISOString() : null, templateId: templateId || null, channelPolicy: policy };
    const serialized = JSON.stringify(body);
    if (request.current?.body !== serialized) request.current = { body: serialized, key: `report-${crypto.randomUUID()}` };
    const result = await access.send(scope, { ...body, idempotencyKey: request.current.key });
    request.current = null; setHistory(current => [result, ...current.filter(item => item.id !== result.id)]); setConfirm(false); setNotice("리포트 안내를 접수했습니다. 발송 결과는 이력에서 확인해 주세요.");
    try { setRecipients(await access.recipients(scope)); } catch { setLoaded(false); setError("접수는 완료했지만 보호자 링크 상태를 다시 확인하지 못했습니다. 다시 불러온 뒤 추가 발송해 주세요."); }
  };
  return <Modal title={`${studentName} 리포트 보내기`} onClose={onClose} dismissible={!busy}>
    <div className={styles.body}>
      <p>공개된 리포트를 보호자에게 안내합니다. 발송 상태는 공급자 접수 기준입니다.</p>
      {error && <p role="alert">{error}</p>}{notice && <p role="status">{notice}</p>}
      <button type="button" className="ghost-button" disabled={busy} onClick={() => { setConfirm(false); setRevision(value => value + 1); }}>보호자·이력 새로고침</button>
      {!loaded && !error && <p role="status">발송 정보를 불러오는 중…</p>}
      <fieldset disabled={busy || !loaded} onChange={() => setConfirm(false)}>
        <label>수신 보호자<select value={recipientId} onChange={event => { setRecipientId(event.target.value); setReissue(false); }}><option value="">보호자 선택</option>{recipients.map(item => <option key={item.guardianRelationId} value={item.guardianRelationId} disabled={!item.receivable}>{studentGuardianLabel(studentName, { name: item.guardianName, relationship: item.guardianRelationship })} · {item.phoneLast4 ? `끝 ${item.phoneLast4}` : "연락처 없음"}{item.primary ? " · 대표" : ""}{!item.receivable ? " · 수신 불가" : ""}</option>)}</select></label>
        {recipient?.existingLinkUsable && !needsLink && !usesCode(template) && <p>기존에 받으신 링크로 확인해 달라는 안내를 보냅니다. 기존 링크 주소를 다시 보내지는 않습니다.</p>}
        {canIssue && recipient && <label className={styles.check}><input type="checkbox" checked={reissue} onChange={event => setReissue(event.target.checked)} />{usesCode(template) ? "기존 접속을 종료하고 다시 연결" : "입장 알림톡 다시 보내기"}</label>}
        {needsLink && !canIssue && <p role="status">관리자에게 새 링크 발급을 요청해 주세요. 강사는 유효한 기존 링크 안내만 보낼 수 있습니다.</p>}
        {needsLink && canIssue && <><p>{usesCode(template) ? "다시 연결하면 이 학생의 다른 보호자를 포함해 기존 링크와 접속이 모두 종료됩니다." : "새 링크를 발급하면 다른 보호자에게 보낸 링크를 포함해 이 학생의 기존 링크가 모두 만료됩니다. 리포트 안내와 별도로 링크와 인증번호를 알림톡 한 건으로 보냅니다. 입장 정보는 문자로 보내지 않습니다."}</p><label>{usesCode(template) ? "보호자 접근 만료 일시" : "새 링크 만료 일시"}<input type="datetime-local" value={expiry} onChange={event => setExpiry(event.target.value)} /><small>현재 이후 180일 이내, 현재 기기 시간대 기준</small></label></>}
        {canIssue && <label>리포트 안내 템플릿<select value={templateId} onChange={event => { const next = templates.find(item => item.id === event.target.value); setTemplateId(event.target.value); setPolicy(usesCode(next) ? "ALIMTALK_ONLY" : next?.alimtalkSendable ? next.defaultChannelPolicy ?? "ALIMTALK_FIRST" : "SMS_ONLY"); }}><option value="">리포트 안내 문자만 (입장 정보 제외)</option>{templates.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
        {templateError && <p>알림톡 템플릿을 불러오지 못했습니다. 리포트 안내 문자를 사용하거나 새로고침해 주세요.</p>}
        {template && usesCode(template) ? <p>알림톡으로만 보내요. 보호자가 공통 링크에서 사용할 확인번호는 발송할 때 자동으로 입력됩니다.{!template.alimtalkSendable && " 승인된 템플릿을 선택해 주세요."}</p> : template && <label>리포트 안내 발송 방법<select value={policy} onChange={event => setPolicy(event.target.value as MessageChannelPolicy)}><option value="SMS_ONLY" disabled={!template.fallbackContent}>문자만</option><option value="ALIMTALK_FIRST" disabled={!template.fallbackContent || !template.alimtalkSendable}>알림톡 우선 · 확정 실패 시 문자</option><option value="ALIMTALK_ONLY" disabled={!template.alimtalkSendable}>알림톡만</option></select></label>}
      </fieldset>
      <button type="button" className="ghost-button" disabled={!valid || busy} onClick={() => setConfirm(true)}>리포트 발송 내용 확인</button>
      {confirm && <section className={styles.confirm} aria-label="리포트 발송 전 확인"><strong>{recipient && studentGuardianLabel(studentName, { name: recipient.guardianName, relationship: recipient.guardianRelationship })}</strong><p>{template && usesCode(template) ? (needsLink ? "새 확인번호 발급 · 기존 링크와 보호자 세션 종료" : "새 확인번호 발급") : needsLink ? "입장 알림톡 별도 발송 · 기존 링크와 기기 기억 해제 · 리포트 안내" : "기존 링크로 확인 안내"} · {policy === "SMS_ONLY" ? "문자" : policy === "ALIMTALK_FIRST" ? "알림톡 우선" : "알림톡만"}</p><button type="button" className="primary-button" disabled={!valid || busy} onClick={() => void run(send)}>{busy ? "접수 중…" : "리포트 발송 접수"}</button></section>}
      <section className={styles.history} aria-label="리포트 발송 이력"><h3>발송 이력</h3>{loaded && history.length === 0 && <p>아직 발송한 안내가 없습니다.</p>}{history.map(item => <article key={item.id}><strong>{studentGuardianLabel(studentName, { name: item.guardianName, relationship: item.guardianRelationship })} · {statusLabels[item.status]}</strong><p>{item.channel === "ALIMTALK" ? "알림톡" : "문자"} · {new Date(item.createdAt).toLocaleString("ko-KR")} · {item.senderName}</p><p>{item.content}</p>{item.revokedOtherGuardianLink && <p>새 링크 발급으로 다른 보호자의 기존 링크가 종료되었습니다.</p>}{item.failureReason && <p>{item.failureReason}</p>}{item.status === "UNKNOWN" && <p>실제 접수 여부를 관리자에게 확인해 주세요. 중복 발송을 막기 위해 재시도하지 않습니다.</p>}{item.status === "FAILED" && item.retryable && <button className="ghost-button" type="button" disabled={busy} onClick={() => void run(async () => { const saved = await access.retry(scope, item.id); setHistory(current => current.map(row => row.id === saved.id ? saved : row)); setNotice("재시도를 접수했습니다."); })}>실패 안내 재시도</button>}</article>)}</section>
    </div>
  </Modal>;
}
