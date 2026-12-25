import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import type { AssistantActionState, AssistantEntry } from "../../entities/assistant/models";
import { AssistantActionCard } from "./AssistantActionCard";
import { messageFailure, noticeCopy } from "./assistant-copy";
import styles from "./AssistantPanel.module.css";

type Props = {
  entry: AssistantEntry;
  actions: Record<string, AssistantActionState>;
  selections: Record<string, string>;
  isSending: boolean;
  isNew: (key: string) => boolean;
  onChoose: (choiceSetId: string, optionKey: string, label: string) => void;
  onRetry: (clientMessageId: string) => void;
  onConfirm: (id: string) => void;
  onCancel: (id: string) => void;
  onLeave: () => void;
};

export function AssistantTurnItem({ entry, actions, selections, isSending, isNew, onChoose, onRetry, onConfirm, onCancel, onLeave }: Props) {
  const firstChoice = useRef<HTMLButtonElement>(null);
  const choices = entry.kind === "turn" ? entry.turn.choices : null;
  useEffect(() => {
    // 사람이 골라야 이어지는 단계이므로 새로 받은 후보의 첫 항목으로 초점을 옮긴다.
    if (choices && isNew(`choice-${choices.choiceSetId}`)) firstChoice.current?.focus();
  }, [choices?.choiceSetId]); // 후보가 처음 나타날 때만 옮긴다.

  if (entry.kind === "outgoing") {
    return <li className={styles.user} data-state={entry.state}>
      <p className={styles.bubble}>{entry.text}</p>
      {entry.state === "sending" && <p className={styles.waiting} role="status">답을 기다리는 중…</p>}
      {entry.state === "failed" && <div className={styles.failed}>
        <p role="alert">{messageFailure(entry.failure)}</p>
        {entry.failure?.kind !== "disabled" && entry.failure?.kind !== "forbidden" && entry.failure?.kind !== "choice-stale" && entry.failure?.kind !== "notice-required" &&
          <button className="ghost-button" disabled={isSending} onClick={() => onRetry(entry.clientMessageId)} type="button">다시 보내기</button>}
      </div>}
    </li>;
  }
  const { turn } = entry;
  if (turn.role === "USER") return <li className={styles.user}><p className={styles.bubble}>{turn.text}</p></li>;
  const chosen = choices ? selections[choices.choiceSetId] : undefined;
  const action = turn.action ? actions[turn.action.id] ?? null : null;
  return <li className={styles.assistant}>
    {turn.text && <p className={styles.reply}>{turn.text}</p>}
    {turn.notices.map(notice => <p className={styles.notice} key={notice}>{noticeCopy[notice]}</p>)}
    {turn.fallbackLink && <p className={styles.reply}><Link onClick={onLeave} to={turn.fallbackLink}>출결 화면 열기</Link></p>}
    {choices && <div aria-label="학생 선택" className={styles.choices} role="group">
      {choices.options.map((option, index) => <button
        aria-pressed={chosen === option.label}
        className={styles.choice}
        disabled={chosen !== undefined || isSending}
        key={option.optionKey}
        onClick={() => onChoose(choices.choiceSetId, option.optionKey, option.label)}
        ref={index === 0 ? firstChoice : undefined}
        type="button"
      >{option.label}</button>)}
    </div>}
    {action && <AssistantActionCard onLeave={onLeave} focusOnArrival={id => isNew(`action-${id}`)} onCancel={onCancel} onConfirm={onConfirm} resolve={id => actions[id] ?? null} state={action} />}
  </li>;
}
