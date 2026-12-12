import { isCancelableCampaign, type MessageCampaign } from "../../entities/messages/message-models";
import { formatKoreaDateTime } from "../../shared/lib/korea-date";
import { targetSummary } from "./message-labels";
import styles from "./ScheduledCampaigns.module.css";

const scheduledTime = (item: MessageCampaign) => item.scheduledAt ? new Date(item.scheduledAt).getTime() : Number.POSITIVE_INFINITY;

/** Scheduled sends have no recipient results yet, so they would otherwise stay hidden until picked in the campaign select. */
export function ScheduledCampaigns({ campaigns, hasOlder, isPending, onCancel, onSelect }: { campaigns: MessageCampaign[]; hasOlder: boolean; isPending: boolean; onCancel: (campaign: MessageCampaign) => void; onSelect: (id: string) => void }) {
  const scheduled = campaigns.filter(item => item.status === "SCHEDULED").sort((a, b) => scheduledTime(a) - scheduledTime(b));
  if (scheduled.length === 0) return null;
  return <section className={styles.scheduled} aria-labelledby="scheduled-campaigns-title">
    <h4 id="scheduled-campaigns-title">예약된 발송 {scheduled.length}건</h4>
    <ul>{scheduled.map(item => <li key={item.id}>
      <button className={styles.title} onClick={() => onSelect(item.id)} type="button">{item.title}</button>
      <span>{item.scheduledAt ? `${formatKoreaDateTime(item.scheduledAt)} 예약` : "예약 시각 확인 필요"}</span>
      <span>{targetSummary(item.targetType)} · {item.recipientCount.toLocaleString("ko-KR")}명</span>
      {isCancelableCampaign(item) ? <button aria-label={`${item.title} 예약 취소`} className={`ghost-button ${styles.cancel}`} disabled={isPending} onClick={() => onCancel(item)} type="button">예약 취소</button> : <span>곧 발송</span>}
    </li>)}</ul>
    {hasOlder && <p>불러온 기록 중 예약된 발송입니다.</p>}
  </section>;
}
