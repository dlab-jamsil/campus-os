import { useEffect, useId, useRef } from "react";
import { Link } from "react-router-dom";
import type { AssistantActionState as ActionCardState } from "../../entities/assistant/models";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { actionFailedMessage, actionRequestFailure, actionStatusLabel } from "./assistant-copy";
import styles from "./AssistantPanel.module.css";

type Props = {
  state: ActionCardState;
  /** 대상이 바뀌어 새로 만든 미리보기를 찾는다. 이전 카드 아래에 이어서 보여 준다. */
  resolve: (id: string) => ActionCardState | null;
  /** 이 패널을 연 뒤 새로 받은 카드면 취소 버튼으로 초점을 옮긴다. */
  focusOnArrival: (id: string) => boolean;
  onConfirm: (id: string) => void;
  onCancel: (id: string) => void;
  /** 결과 링크로 다른 화면에 갈 때 패널을 닫는다. */
  onLeave: () => void;
};

const isCancelTool = (tool: string) => tool.includes("cancel");

function resultText(state: ActionCardState, hasNext: boolean) {
  const { card, outcome } = state;
  switch (card.status) {
    case "EXECUTED":
      if (outcome?.result?.created === false) return "이미 결석 예정이 있어 그대로 두었어요.";
      return isCancelTool(card.tool) ? "결석 예정을 취소했어요." : "결석 예정으로 등록했어요.";
    case "CANCELLED": return "실행하지 않았어요.";
    case "EXPIRED": return "확인할 수 있는 시간이 지났어요. 필요하면 다시 요청해 주세요.";
    case "STALE": return hasNext ? "그사이 출결이나 수업 시간이 바뀌었어요. 아래 새 내용으로 다시 확인해 주세요." : "그사이 출결이나 수업 시간이 바뀌었어요. 다시 요청해 주세요.";
    case "FAILED": return actionFailedMessage(outcome?.errorCode ?? null);
    case "UNKNOWN": return "상태를 확인하지 못했어요. 출결 화면에서 확인해 주세요.";
    default: return null;
  }
}

/** 서버 템플릿이 만든 미리보기. 모델 문장은 들어오지 않으며 확인을 눌러야만 실행된다. */
export function AssistantActionCard({ state, resolve, focusOnArrival, onConfirm, onCancel, onLeave }: Props) {
  const { card, pending, failure, outcome } = state;
  const next = state.nextActionId && state.nextActionId !== card.id ? resolve(state.nextActionId) : null;
  const titleId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const proposed = card.status === "PROPOSED";
  useEffect(() => {
    // Enter로 바로 실행되지 않게 초점은 안전한 쪽(취소)에 둔다.
    if (proposed && focusOnArrival(card.id)) cancelRef.current?.focus({ preventScroll: false });
  }, [card.id]); // 카드가 처음 나타날 때만 옮긴다.
  const text = resultText(state, next !== null);
  const link = card.status === "EXECUTED" ? outcome?.result?.link ?? null : null;
  const title = card.title ?? (isCancelTool(card.tool) ? "결석 예정 취소" : "결석 예정 등록");
  return <>
    <article aria-labelledby={titleId} className={styles.card} data-status={card.status}>
      <div className={styles.cardHead}>
        <h3 id={titleId}>{title}</h3>
        {card.status !== "PROPOSED" && <StatusBadge status={actionStatusLabel[card.status]} tone={card.status === "EXECUTED" ? "done" : card.status === "FAILED" ? "action" : "neutral"} />}
      </div>
      {card.description && <p className={styles.cardBody}>{card.description}</p>}
      {card.reason && <p className={styles.cardMeta}><span>사유</span> {card.reason}</p>}
      {text && <p className={styles.cardResult} role={card.status === "FAILED" ? "alert" : "status"}>{text}{link && <> <Link onClick={onLeave} to={link}>출결 화면에서 보기</Link></>}</p>}
      {failure && <p className={styles.cardError} role="alert">{actionRequestFailure(failure)}</p>}
      {proposed && <div className={styles.cardActions}>
        <button ref={cancelRef} className="ghost-button" disabled={pending !== null} onClick={() => onCancel(card.id)} type="button">{pending === "cancel" ? "취소하는 중…" : "취소"}</button>
        <button className="primary-button" disabled={pending !== null} onClick={() => onConfirm(card.id)} type="button">{pending === "confirm" ? "처리하는 중…" : card.confirmLabel ?? "확인"}</button>
      </div>}
    </article>
    {next && <AssistantActionCard focusOnArrival={focusOnArrival} onLeave={onLeave} resolve={resolve} onCancel={onCancel} onConfirm={onConfirm} state={next} />}
  </>;
}
