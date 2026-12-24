import { useRef, useState } from "react";
import { Modal } from "../../shared/ui/Modal";
import styles from "./MessageDraftAssistant.module.css";

/**
 * 첫 사용 안내. 확인은 서버에 계정별로 한 번 기록되며(`PUT /v1/ai-assist/acknowledgement`) 확인한 계정에는 다시 나오지 않는다.
 * `onAcknowledge`가 없으면 다시 읽기 전용으로 연다.
 */
export function AiAssistNotice({ onAcknowledge, onClose }: { onAcknowledge?: () => Promise<void>; onClose: () => void }) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const confirm = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const acknowledge = async () => {
    if (!onAcknowledge || pending) return;
    setPending(true); setFailed(false);
    try { await onAcknowledge(); }
    catch { setFailed(true); setPending(false); }
  };
  return <Modal className={styles.notice} title="작성 도우미를 쓰기 전에 확인해 주세요" onClose={onClose} dismissible={!pending} initialFocusRef={onAcknowledge ? confirm : close}>
    <ul className={styles.noticeList}>
      <li><strong>보내는 내용</strong> 꼭 들어갈 내용, 다듬을 본문, 알림톡 템플릿 문구를 국외 AI 서비스로 보내 초안을 만들어요.</li>
      <li><strong>보내지 않는 정보</strong> 학생·보호자·직원 이름, 전화번호, 이메일은 자동으로 가린 뒤 보내요. 받는 사람 목록과 상담 기록은 보내지 않아요.</li>
      <li><strong>쓸 때 주의</strong> 꼭 들어갈 내용에 실명이나 연락처를 쓰지 마세요. 받는 분 이름은 발송할 때 자동으로 들어가요.</li>
      <li><strong>검토 책임</strong> 초안은 본문에 넣기 전까지 저장되거나 발송되지 않아요. 보내기 전에 내용을 확인하는 것은 작성한 분의 몫이에요.</li>
    </ul>
    {onAcknowledge && <p className={styles.noticeHint}>확인하면 이 계정에서는 이 안내가 다시 나오지 않아요. 작성 도우미의 <strong>보내는 내용 안내</strong>에서 다시 볼 수 있어요.</p>}
    {failed && <p className={styles.error} role="alert">확인 기록을 남기지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.</p>}
    <div className={styles.noticeActions}>
      <button ref={close} className="ghost-button" disabled={pending} onClick={onClose} type="button">닫기</button>
      {onAcknowledge && <button ref={confirm} className="primary-button" disabled={pending} onClick={() => void acknowledge()} type="button">{pending ? "기록하는 중…" : "확인했어요"}</button>}
    </div>
  </Modal>;
}
