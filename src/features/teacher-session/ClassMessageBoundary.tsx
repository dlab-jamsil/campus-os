import { ChevronDown, MessageSquarePlus, RefreshCw } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import type { AttendanceRow } from "../../entities/models";
import type { ClassMessageCommands } from "../../entities/messages/teacher-class-message-models";
import type { MessageDelivery, MessageDeliveryStatus } from "../../entities/messages/message-models";
import { canRetryClassDelivery, useClassMessages } from "./useClassMessages";
import { studentGuardianLabel } from "../../entities/guardian/guardian-display";
import styles from "./ClassMessageBoundary.module.css";

const statusLabels: Record<MessageDeliveryStatus, string> = { PENDING: "발송 대기", SENDING: "발송 처리 중", SENT: "발송 완료", FAILED: "발송 실패", UNKNOWN: "결과 미확인", CANCELED: "취소됨", UNRECOGNIZED: "알 수 없음" };
function deliverySummary(rows: MessageDelivery[]) {
  if (rows.some(row => row.status === "UNKNOWN")) return "결과 미확인";
  if (rows.some(row => row.status === "FAILED")) return "발송 실패";
  if (rows.length && rows.every(row => row.status === "SENT")) return "발송 완료";
  if (rows.some(row => row.status === "CANCELED" || row.status === "UNRECOGNIZED")) return "확인 필요";
  return "결과 확인 중";
}

type Props = { sessionId: string; scope: string; rows: AttendanceRow[]; commands: ClassMessageCommands; onState: (state: { dirty: boolean; pending: boolean }) => void };
export function ClassMessageBoundary({ sessionId, scope, rows, commands, onState }: Props) {
  const [expanded, setExpanded] = useState(false);
  const panelId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const revealEditor = useRef(false);
  const confirmButton = useRef<HTMLButtonElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const contentId = useId();
  const state = useClassMessages(sessionId, scope, commands);
  useEffect(() => onState({ dirty: state.dirty, pending: state.pending }), [onState, state.dirty, state.pending]);
  const name = (studentId: string) => rows.find(row => row.studentId === studentId)?.student ?? "학생 이름 미확인";
  const label = (row: typeof state.recipients[number]) => studentGuardianLabel(name(row.studentId), { relationship: row.relationship });
  const hasRecipients = state.recipients.some(row => row.receivable);
  const warning = state.error || (!state.key && state.recipientError);
  const summary = warning ? "확인 필요" : state.key ? deliverySummary(state.campaign?.recipients ?? []) : "";
  const focusRecipients = () => {
    if (!panel.current) return;
    panel.current.scrollTop = 0;
    panel.current.querySelector<HTMLInputElement>("input:enabled")?.focus();
  };
  useEffect(() => {
    if (state.key || warning) setExpanded(true);
  }, [state.key, warning, state.campaign]);
  useLayoutEffect(() => {
    if (!expanded) return;
    if (state.key) {
      revealEditor.current = false;
      panel.current?.querySelector('[role="status"]')?.scrollIntoView({ block: "nearest" });
      return;
    }
    if (!revealEditor.current || state.loading) return;
    revealEditor.current = false;
    if (!editor.current) return;
    if (!window.matchMedia("(pointer: coarse)").matches) editor.current.focus({ preventScroll: true });
    confirmButton.current?.scrollIntoView({ block: "nearest" });
  }, [expanded, state.key, state.loading]);
  const chosen = state.recipients.filter(row => row.receivable && state.selected.includes(row.guardianRelationId));
  return <section data-message-expanded={expanded} aria-label="보호자 문자" className={styles.boundary}>
    <div className={styles.heading}>
      <button type="button" aria-expanded={expanded} aria-controls={panelId} onClick={() => { revealEditor.current = !expanded; setExpanded(!expanded); }}>
        보호자 문자 <ChevronDown size={17} aria-hidden="true" />
      </button>
      {summary && <p>{summary}</p>}
      {expanded && !state.key && hasRecipients && !warning && (
        <button type="button" className="ghost-button" disabled={state.loading || state.pending} onClick={focusRecipients}>대상 선택</button>
      )}
      {expanded && !state.key && <IconButton plain label="문자 대상 다시 불러오기" disabled={state.pending} aria-disabled={state.loading || state.pending} onClick={() => { if (!state.loading) void state.loadRecipients(); }}>
        <RefreshCw size={17} aria-hidden="true" />
      </IconButton>}
    </div>
    <div id={panelId} hidden={!expanded} ref={panel} className={styles.body}>
      {!state.key && hasRecipients && <p>대상과 내용을 확인한 뒤 직접 발송해 주세요. 출결 저장으로 문자가 발송되지는 않습니다.</p>}
      {state.error && <p role="alert">{state.error}</p>}
      {state.key ? <>
        {state.campaign ? <>
          <p role="status">문자 요청이 접수됐습니다. 수신 결과에서 실제 발송 여부를 확인해 주세요.</p>
          <p className={styles.content}>{state.campaign.content}</p>
          <ul aria-label="문자 수신 결과">{state.campaign.recipients.map(row => <li key={row.id} className={styles.delivery}>
            <strong>{studentGuardianLabel(row.studentName, { name: row.guardianName, relationship: row.guardianRelationship })}</strong>
            <span>{row.maskedPhone} · {statusLabels[row.status] ?? "알 수 없음"} · 시도 {row.attemptCount}회</span>
            {row.sentAt && <span>발송 시각 {new Date(row.sentAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}</span>}
            {row.failureReason && <span>{row.failureReason}</span>}
            {row.status === "UNKNOWN" && <p>실제 발송됐을 수 있어 재시도하지 않습니다. 상태를 다시 조회하거나 데스크에 확인해 주세요.</p>}
            {row.status === "FAILED" && <p>{canRetryClassDelivery(row) ? "자동 재처리로 상태가 바뀔 수 있습니다. 재시도 전에 최신 상태를 확인합니다." : "현재 재시도할 수 없습니다. 데스크에 확인해 주세요."}</p>}
            {canRetryClassDelivery(row) && <button className="ghost-button" disabled={state.pending} onClick={() => void state.retry(row.id)} type="button">{row.studentName} 실패 문자 재시도</button>}
          </li>)}</ul>
        </> : <p role="status">이 수업의 이전 문자 요청을 확인하고 있습니다. 결과를 확인하기 전 새 문자로 발송하지 않습니다.</p>}
        <div className={styles.actions}>
          <button className="ghost-button" disabled={state.pending} onClick={() => void state.refresh()} type="button">문자 상태 다시 조회</button>
          {state.canResubmit && <button className="ghost-button" disabled={state.pending} onClick={() => void state.resubmit()} type="button">같은 요청 다시 접수</button>}
          {state.campaign && state.campaign.recipients.length > 0 && state.campaign.recipients.every(row => row.status === "SENT") && <IconButton label="새 문자 작성" disabled={state.pending} onClick={() => void state.newMessage()} type="button"><MessageSquarePlus aria-hidden="true" size={17} /></IconButton>}
        </div>
      </> : <>
        {state.recipientError && <p role="alert">{state.recipientError}</p>}
        {state.loading ? <p role="status">받는 보호자를 불러오는 중…</p> : state.recipientError ? null : !hasRecipients ? <p>문자를 받을 보호자가 없어요.</p> : <>
          <fieldset disabled={state.pending} className={styles.recipients}><legend>문자 대상 선택</legend>
            {state.recipients.map(row => <label key={`${row.studentId}:${row.guardianRelationId}`}>
              <input type="checkbox" checked={state.selected.includes(row.guardianRelationId)} disabled={!row.receivable} onChange={event => state.setSelected(ids => event.target.checked ? [...ids, row.guardianRelationId] : ids.filter(id => id !== row.guardianRelationId))} />
              <span>{label(row)}{!row.receivable && " · 수신 불가"}</span>
            </label>)}
          </fieldset>
          <div className={styles.message}><label htmlFor={contentId}>문자 내용</label><textarea ref={editor} id={contentId} disabled={state.pending} maxLength={2000} rows={3} value={state.content} onChange={event => state.setContent(event.target.value)} /></div>
          <p>{state.content.length}/2,000자 · 받는 보호자 {chosen.length}명 선택 (최대 100명, 동일 번호는 한 번 발송)</p>
          <button ref={confirmButton} className="primary-button" disabled={state.pending || !state.content.trim() || chosen.length === 0 || chosen.length > 100} onClick={() => void state.send(chosen.map(label))} type="button">문자 대상·내용 확인</button>
        </>}
      </>}
    </div>
  </section>;
}
