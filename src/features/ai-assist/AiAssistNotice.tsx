import { useRef, useState } from "react";
import { Modal } from "../../shared/ui/Modal";
import styles from "./MessageDraftAssistant.module.css";

/**
 * 첫 사용 안내. 확인은 서버에 계정별로 한 번 기록되며(`PUT /v1/ai-assist/acknowledgement`) 확인한 계정에는 다시 나오지 않는다.
 * `onAcknowledge`가 없으면 다시 읽기 전용으로 연다.
 */
export function AiAssistNotice({ onAcknowledge, onClose, variant = "message" }: { onAcknowledge?: () => Promise<void>; onClose: () => void; variant?: "message" | "report" }) {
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
    {variant === "report" ? <ul className={styles.noticeList}>
      <li><strong>보내는 내용</strong> 과정 이름, 자료 기간, 고른 자료(수업 기록 진도·학생 메모·출결·진단 결과·학습 목표 진도), 선생님 메모, 블록 제목과 작성 안내를 국외 AI 서비스로 보내 초안을 만들어요.</li>
      <li><strong>보내지 않는 정보</strong> 학생·보호자·직원 이름, 전화번호, 이메일은 자동으로 가린 뒤 보내요. 수업 기록 본문, 상담 기록, 검토자 메모는 보내지 않아요. 학생 이름은 받은 초안에 다시 넣어 드려요.</li>
      <li><strong>쓸 때 주의</strong> 선생님 메모에 형제·친구 이름, 학교, 건강이나 가정 사정은 쓰지 마세요. 자동으로 가려지지 않아요.</li>
      <li><strong>검토 책임</strong> 초안은 리포트를 저장하기 전까지 저장되거나 공개되지 않아요. 공개하기 전에 내용과 숫자를 확인하는 것은 작성한 분의 몫이에요.</li>
    </ul> : <ul className={styles.noticeList}>
      <li><strong>보내는 내용</strong> 꼭 들어갈 내용, 다듬을 본문, 알림톡 템플릿 문구를 국외 AI 서비스로 보내 초안을 만들어요.</li>
      <li><strong>보내지 않는 정보</strong> 학생·보호자·직원 이름, 전화번호, 이메일은 자동으로 가린 뒤 보내요. 받는 사람 목록과 상담 기록은 보내지 않아요.</li>
      <li><strong>쓸 때 주의</strong> 꼭 들어갈 내용에 실명이나 연락처를 쓰지 마세요. 받는 분 이름은 발송할 때 자동으로 들어가요.</li>
      <li><strong>검토 책임</strong> 초안은 본문에 넣기 전까지 저장되거나 발송되지 않아요. 보내기 전에 내용을 확인하는 것은 작성한 분의 몫이에요.</li>
    </ul>}
    {onAcknowledge && <p className={styles.noticeHint}>확인하면 이 계정에서는 이 안내가 다시 나오지 않아요. 작성 도우미의 <strong>{variant === "report" ? "외부로 보내는 내용" : "보내는 내용 안내"}</strong>에서 다시 볼 수 있어요.</p>}
    {failed && <p className={styles.error} role="alert">확인 기록을 남기지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.</p>}
    <div className={styles.noticeActions}>
      <button ref={close} className="ghost-button" disabled={pending} onClick={onClose} type="button">닫기</button>
      {onAcknowledge && <button ref={confirm} className="primary-button" disabled={pending} onClick={() => void acknowledge()} type="button">{pending ? "기록하는 중…" : "확인했어요"}</button>}
    </div>
  </Modal>;
}
