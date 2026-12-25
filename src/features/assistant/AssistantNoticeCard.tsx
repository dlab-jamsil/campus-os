import { useEffect, useId, useRef, useState } from "react";
import styles from "./AssistantPanel.module.css";

/**
 * 첫 사용 안내. 작성 도우미와 같은 계정 기록(`PUT /v1/ai-assist/acknowledgement`)을 쓰므로
 * 어느 쪽에서 확인해도 다시 나오지 않는다.
 */
export function AssistantNoticeCard({ onAcknowledge }: { onAcknowledge: () => Promise<void> }) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const titleId = useId();
  const confirm = useRef<HTMLButtonElement>(null);
  useEffect(() => { confirm.current?.focus(); }, []);
  const acknowledge = async () => {
    if (pending) return;
    setPending(true); setFailed(false);
    try { await onAcknowledge(); }
    catch { setFailed(true); setPending(false); }
  };
  return <section aria-labelledby={titleId} className={styles.intro}>
    <h3 id={titleId}>쓰기 전에 확인해 주세요</h3>
    <ul>
      <li><strong>보내는 내용</strong> 입력한 요청과 도우미가 조회한 학년, 반·과정 이름, 수업 날짜·시각, 출결 상태를 국외 AI 서비스로 보내 요청을 해석해요.</li>
      <li><strong>가리는 정보</strong> 재원생·휴원생 이름은 학생 표시로 바꾸고 전화번호, 이메일, 네 자리 이상 숫자는 가린 뒤 보내요. 보호자 정보는 보내지 않아요.</li>
      <li><strong>쓸 때 주의</strong> 대기생·퇴원생·보호자 이름, 건강이나 가정 사정은 쓰지 마세요. 자동으로 가려지지 않아요.</li>
      <li><strong>실행</strong> 도우미는 결석 예정을 제안만 해요. 카드에서 확인을 눌러야 등록·취소돼요. 대화는 30일 뒤 지워지고 직접 지울 수도 있어요.</li>
    </ul>
    {failed && <p className={styles.formError} role="alert">확인 기록을 남기지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.</p>}
    <button className="primary-button" disabled={pending} onClick={() => void acknowledge()} ref={confirm} type="button">{pending ? "기록하는 중…" : "확인했어요"}</button>
  </section>;
}
