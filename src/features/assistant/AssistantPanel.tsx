import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link } from "react-router-dom";
import type { OpsAssistantAccess } from "../../entities/assistant/models";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { LoadingSkeleton } from "../../shared/ui/LoadingSkeleton";
import { Modal } from "../../shared/ui/Modal";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import { AssistantNoticeCard } from "./AssistantNoticeCard";
import { AssistantTurnItem } from "./AssistantTurnItem";
import { assistantName } from "./assistant-copy";
import styles from "./AssistantPanel.module.css";

const MAX_LENGTH = 1000;
/** 터치 기기에서는 입력칸에 바로 초점을 두지 않는다(화면 키보드가 대화를 가린다). */
const finePointer = () => typeof window !== "undefined" && window.matchMedia?.("(pointer: fine)").matches;

/** 상단 바에서 여는 운영 도우미. 대화는 서버에 있고 쓰기는 카드의 확인 버튼으로만 실행된다. */
export function AssistantPanel({ assistant, onClose }: { assistant: OpsAssistantAccess; onClose: () => void }) {
  const { status, blocked, entries, actions, selections, isSending } = assistant;
  const [draft, setDraft] = useState("");
  const [clearFailed, setClearFailed] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const log = useRef<HTMLOListElement>(null);
  const confirmDiscard = useConfirmation();
  // 패널을 열 때 이미 있던 카드·후보로는 초점을 옮기지 않는다.
  const seen = useRef<Set<string> | null>(null);
  if (!seen.current) seen.current = new Set([
    ...Object.keys(actions).map(id => `action-${id}`),
    ...entries.flatMap(entry => entry.kind === "turn" && entry.turn.choices ? [`choice-${entry.turn.choices.choiceSetId}`] : []),
  ]);
  const isNew = (key: string) => {
    if (seen.current!.has(key)) return false;
    seen.current!.add(key);
    return true;
  };

  useEffect(() => {
    const list = log.current;
    if (list) list.scrollTop = list.scrollHeight;
  }, [entries.length, isSending]);

  const ready = Boolean(status.data?.enabled && status.data.noticeAcknowledged && !blocked);
  const wasReady = useRef(ready);
  useEffect(() => {
    // 첫 사용 안내를 확인해 입력칸이 새로 나타나면 그곳으로 초점을 옮긴다.
    if (ready && !wasReady.current && finePointer()) input.current?.focus();
    wasReady.current = ready;
  }, [ready]);
  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (!draft.trim() || isSending) return;
    assistant.send(draft);
    setDraft("");
  };
  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    // 한글 조합 중 Enter는 글자 확정이다.
    if (event.nativeEvent.isComposing || event.keyCode === 229 || event.repeat) return;
    submit();
  };
  const clear = async () => {
    const accepted = await confirmDiscard({ title: "대화를 지울까요?", description: "이 대화의 메시지를 바로 지워요. 이미 등록한 결석 예정은 그대로 남아요.", confirmLabel: "대화 지우기" });
    if (!accepted) return;
    setClearFailed(false);
    try { await assistant.clear(); input.current?.focus(); }
    catch { setClearFailed(true); }
  };

  const headerAction = entries.length > 0 && !blocked
    ? <button className={`ghost-button ${styles.clear}`} disabled={isSending} onClick={() => void clear()} type="button">대화 지우기</button>
    : null;

  return <Modal className={styles.drawer} closeLabel={`${assistantName} 닫기`} headerAction={headerAction} initialFocusRef={finePointer() ? input : undefined} onClose={onClose} placement="drawer" title={assistantName}>
    {status.isLoading && !status.data && <div className={styles.state}><LoadingSkeleton label="도우미를 준비하는 중" rows={3} /></div>}
    {status.error && <div className={styles.state}><AsyncStateNotice error={status.error} isLoading={status.isLoading} isPending={false} message="도우미 상태를 확인하지 못했어요." onRetry={status.retry} /></div>}
    {blocked && <div className={styles.state} role="alert">
      <p>{blocked === "disabled" ? "운영 도우미가 꺼져 있어요." : "이 계정은 운영 도우미를 쓸 수 없어요."} 결석 예정은 출결 화면에서 등록해 주세요.</p>
      <Link onClick={onClose} to="/attendance">출결 화면 열기</Link>
    </div>}
    {!blocked && status.data && !status.data.enabled && <p className={styles.state} role="status">운영 도우미가 꺼져 있어요. 결석 예정은 출결 화면에서 등록해 주세요.</p>}
    {!blocked && status.data?.enabled && !status.data.noticeAcknowledged && <AssistantNoticeCard onAcknowledge={assistant.acknowledge} />}
    {ready && <>
      <ol aria-label="대화" aria-live="polite" aria-relevant="additions" className={styles.log} ref={log}>
        {entries.length === 0 && <li className={styles.empty}>학생의 결석 예정 등록·취소와 출결 조회를 도와드려요.</li>}
        {entries.map(entry => <AssistantTurnItem
          actions={actions} entry={entry} isNew={isNew} isSending={isSending} key={entry.key}
          onCancel={assistant.cancel} onChoose={assistant.choose} onConfirm={assistant.confirm} onLeave={onClose} onRetry={assistant.retry} selections={selections}
        />)}
      </ol>
      {clearFailed && <p className={styles.formError} role="alert">대화를 지우지 못했어요. 잠시 뒤 다시 시도해 주세요.</p>}
      <form className={styles.composer} onSubmit={submit}>
        <label className="sr-only" htmlFor="ops-assistant-input">{assistantName}에게 보낼 메시지</label>
        <textarea autoComplete="off" id="ops-assistant-input" name="assistant-message" maxLength={MAX_LENGTH} onChange={event => setDraft(event.target.value)} onKeyDown={onKeyDown} ref={input} rows={2} value={draft} />
        <button className="primary-button" disabled={isSending || !draft.trim()} type="submit">보내기</button>
      </form>
    </>}
  </Modal>;
}
