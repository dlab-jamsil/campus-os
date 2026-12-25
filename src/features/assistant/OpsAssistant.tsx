import { ArrowUp, MessageSquareText, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import type { AssistantActionState, OpsAssistantAccess } from "../../entities/assistant/models";
import styles from "./OpsAssistant.module.css";

const errors = {
  "choice-stale": "후보가 바뀌었습니다. 학생 이름을 다시 입력해 주세요.",
  "conversation-gone": "대화가 만료되었습니다. 새로 질문해 주세요.",
  "turn-in-progress": "이전 요청을 처리 중입니다. 잠시 후 다시 시도해 주세요.",
  "invalid-message": "질문을 다시 입력해 주세요.",
  "network": "연결이 끊겼습니다. 인터넷 연결을 확인해 주세요.",
  "timeout": "응답 시간이 초과되었습니다.",
  "unknown": "답을 받지 못했습니다.",
};

function Preview({ state, access, busy }: { state: AssistantActionState; access: OpsAssistantAccess; busy: boolean }) {
  const { card, outcome, failure } = state;
  const [expired, setExpired] = useState(false);
  const cancel = useRef<HTMLButtonElement>(null);
  const status = outcome?.status ?? card.status;
  useEffect(() => {
    if (status !== "PROPOSED") return;
    const delay = Date.parse(card.expiresAt) - Date.now();
    if (!(delay > 0)) { setExpired(true); return; }
    cancel.current?.focus();
    const timer = window.setTimeout(() => setExpired(true), delay);
    return () => window.clearTimeout(timer);
  }, [card.expiresAt, status]);
  const supported = ["propose_planned_absence", "propose_cancel_planned_absence"].includes(card.tool);
  const message = {
    EXPIRED: "확인 시간이 지났습니다. 다시 요청해 주세요.",
    EXECUTED: card.tool === "propose_planned_absence" ? "결석 예정을 등록했습니다." : "결석 예정을 취소했습니다.",
    CANCELLED: "요청을 취소했습니다.",
    STALE: outcome?.newAction ? "수업 정보가 바뀌었습니다. 새 내용을 확인해 주세요." : "수업 정보가 바뀌었습니다. 다시 요청해 주세요.",
    FAILED: "처리하지 못했습니다. 출결 화면에서 확인해 주세요.",
    UNKNOWN: "출결 화면에서 처리 결과를 확인해 주세요.",
    PROPOSED: expired ? "확인 시간이 지났습니다. 다시 요청해 주세요." : null,
  }[status];
  if (failure?.kind === "action-forbidden" || failure?.kind === "forbidden") return <p role="alert">이 요청을 처리할 권한이 없습니다.</p>;
  if (failure?.kind === "action-not-found") return <p role="alert">요청을 찾을 수 없습니다. 다시 질문해 주세요.</p>;
  if (failure?.kind === "action-resolved") return <p role="status">이미 처리된 요청입니다. <Link to="/attendance">출결 확인</Link></p>;
  if (message) return <p role="status">{message} {status === "EXECUTED" && <Link to={outcome?.result?.link ?? "/attendance"}>출결 보기</Link>}</p>;
  if (!supported || !card.title || !card.description || !card.confirmLabel) return <p>미리보기를 표시할 수 없습니다. 출결 화면에서 확인해 주세요.</p>;
  return <section className={styles.preview}>
    <strong>{card.title}</strong>
    <p>{card.description}</p>
    {card.reason && <p>사유 {card.reason}</p>}
    {failure && <p role="alert">처리 결과를 확인할 수 없습니다. 출결을 확인한 뒤 다시 시도해 주세요.</p>}
    <div className={styles.row}>
      <button type="button" disabled={busy} ref={cancel} onClick={() => access.cancel(card.id)}>{card.tool === "propose_cancel_planned_absence" ? "그대로 두기" : "취소"}</button>
      <button type="button" disabled={busy} className={styles.primary} onClick={() => access.confirm(card.id)}>{card.confirmLabel}</button>
    </div>
  </section>;
}

export function OpsAssistant({ access }: { access: OpsAssistantAccess }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState("");
  const acknowledged = access.status.data?.noticeAcknowledged;
  const busy = pending || access.isSending || Object.values(access.actions).some(action => action.pending);
  const perform = async (clear: boolean) => {
    setPending(true);
    setFailure("");
    try {
      if (clear) { await access.clear(); setText(""); setDeleting(false); }
      else await access.acknowledge();
    } catch {
      setFailure(clear ? "대화를 삭제하지 못했습니다. 다시 시도해 주세요." : "안내 확인을 저장하지 못했습니다. 다시 시도해 주세요.");
    } finally { setPending(false); }
  };
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [access.entries, access.actions]);
  useEffect(() => {
    if (dialog.current?.open && !deleting && acknowledged) input.current?.focus();
  }, [acknowledged, deleting]);
  return <>
    <button type="button" className={styles.launch} aria-haspopup="dialog" onClick={() => {
      dialog.current?.showModal();
      input.current?.focus();
    }}><MessageSquareText aria-hidden size={18} />운영 도우미</button>
    {createPortal(<dialog className={styles.panel} ref={dialog} aria-labelledby="assistant-title"
      onKeyDown={event => event.stopPropagation()} onClose={() => { setDeleting(false); setFailure(""); }}
      onClick={event => { if ((event.target as HTMLElement).closest("a")) dialog.current?.close(); }}>
      <header className={styles.row}>
        <h2 id="assistant-title">운영 도우미</h2>
        {!!access.entries.length && <button type="button" disabled={busy} aria-label="대화 삭제" title="대화 삭제" onClick={() => setDeleting(true)}><Trash2 aria-hidden size={18} /></button>}
        <button type="button" aria-label="닫기" onClick={() => dialog.current?.close()}><X aria-hidden size={20} /></button>
      </header>
      {failure && <p role="alert">{failure}</p>}
      {deleting ? <section className={styles.notice}>
        <strong>대화를 삭제할까요?</strong>
        <p>확인하지 않은 요청은 만료됩니다. 이미 변경한 출결은 그대로 남습니다.</p>
        <div className={styles.row}>
          <button autoFocus type="button" disabled={pending} onClick={() => { setFailure(""); setDeleting(false); }}>취소</button>
          <button type="button" disabled={pending} onClick={() => void perform(true)}>삭제</button>
        </div>
      </section> : access.blocked ? <section className={styles.notice}>
        <p>{access.blocked === "disabled" ? "운영 도우미가 꺼져 있습니다." : "운영 도우미를 사용할 권한이 없습니다."}</p>
        <button type="button" onClick={access.status.retry}>다시 확인</button>
      </section> : !acknowledged ? <section className={styles.notice}>
        <strong>AI를 사용하기 전에</strong>
        <p>질문과 출결 정보를 외부 AI 서비스에 보냅니다. 등록된 학생 이름은 가명으로 바꿉니다. 명단에 없는 이름과 연락처 등 개인정보는 입력하지 마세요.</p>
        <p>대화는 30일간 보관하며 직접 삭제할 수 있습니다.</p>
        <p>AI 답변은 틀릴 수 있습니다. 변경 전에 학생과 수업을 확인해 주세요.</p>
        <button type="button" className={styles.primary} disabled={pending} onClick={() => void perform(false)}>확인하고 시작</button>
      </section> : <>
        <div role="log" ref={log} aria-label="대화 내용" className={styles.log}>
          {!access.entries.length && <div className={styles.empty}>
            <strong>출결을 조회하거나 결석 예정을 변경할 수 있습니다.</strong>
            <p>학생 이름과 날짜를 함께 입력해 주세요.</p>
          </div>}
          {access.entries.map(entry => {
            if (entry.kind === "outgoing") {
              const kind = entry.failure?.kind;
              return <div key={entry.key}>
                <p className={styles.user}>{entry.text}</p>
                {!kind ? <p>답을 기다리는 중…</p> : <>
                  <p role="alert">{errors[kind as keyof typeof errors] ?? errors.unknown}</p>
                  {["network", "timeout", "turn-in-progress", "unknown", "notice-required"].includes(kind) &&
                    <button type="button" disabled={busy} onClick={() => access.retry(entry.clientMessageId)}>다시 시도</button>}
                </>}
              </div>;
            }
            const { turn } = entry;
            const choices = turn.choices;
            const labels = choices?.options.map(option => option.label.trim().replace(/\s+/g, " ")) ?? [];
            const ambiguous = labels.map(label => !label || labels.indexOf(label) !== labels.lastIndexOf(label));
            let state = turn.action && access.actions[turn.action.id];
            const cards = [];
            const visited = new Set<string>();
            while (state && !visited.has(state.card.id)) {
              visited.add(state.card.id);
              cards.push(<Preview key={state.card.id} state={state} access={access} busy={busy} />);
              state = state.nextActionId ? access.actions[state.nextActionId] : null;
            }
            return <div key={entry.key}>
              <p className={turn.role === "USER" ? styles.user : undefined}>{turn.text}</p>
              {turn.notices.includes("NUMERIC_ID_MASKED") && <p>학번 대신 학생 이름을 써 주세요.</p>}
              {turn.notices.includes("CONTACT_REDACTED") && <p>연락처를 가렸습니다.</p>}
              {turn.fallbackLink && <Link to={turn.fallbackLink}>출결 보기</Link>}
              {choices && access.selections[choices.choiceSetId] === undefined && <div className={styles.choices}>
                {choices.options.map((option, index) => <button key={option.optionKey} type="button" disabled={busy || ambiguous[index]}
                  onClick={() => access.choose(choices.choiceSetId, option.optionKey, option.label)}>{option.label}</button>)}
                {ambiguous.some(Boolean) && <p>구분할 수 없는 학생은 <Link to="/attendance">출결 화면</Link>에서 직접 확인해 주세요.</p>}
              </div>}
              {cards}
            </div>;
          })}
        </div>
        <form className={styles.row} onSubmit={event => {
          event.preventDefault();
          if (!text.trim() || busy) return;
          access.send(text); setText(""); input.current?.focus();
        }}>
          <input ref={input} aria-label="도우미에게 질문" maxLength={1000} value={text} onChange={event => setText(event.target.value)} placeholder="출결에 대해 물어보세요" autoComplete="off" />
          <button type="submit" aria-label="보내기" className={styles.primary} disabled={busy || !text.trim()}><ArrowUp aria-hidden size={20} /></button>
        </form>
      </>}
    </dialog>, document.body)}
  </>;
}
