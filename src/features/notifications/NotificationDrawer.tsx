import { notificationCategoryLabel } from "../../entities/dashboard/notification-labels";
import type { UserNotification } from "../../entities/dashboard/api/dashboard-repository";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { LoadingSkeleton } from "../../shared/ui/LoadingSkeleton";
import { Modal } from "../../shared/ui/Modal";
import styles from "./NotificationDrawer.module.css";

const formatTime = (value: string) => new Intl.DateTimeFormat("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(value));
export function NotificationDrawer({ error, isLoading, items, onClose, onMarkRead, onUnreadOnlyChange, pendingId, unreadOnly }: { error: Error | null; isLoading: boolean; items: UserNotification[]; onClose: () => void; onMarkRead: (id: number) => Promise<void>; onUnreadOnlyChange: (value: boolean) => void; pendingId: number | null; unreadOnly: boolean }) {
  return <Modal ariaLabel="알림 기록" closeLabel="알림 닫기" onClose={onClose} placement="drawer" title="알림">
    <div className={styles.toolbar}><button aria-pressed={!unreadOnly} className={!unreadOnly ? styles.active : ""} onClick={() => onUnreadOnlyChange(false)} type="button">전체</button><button aria-pressed={unreadOnly} className={unreadOnly ? styles.active : ""} onClick={() => onUnreadOnlyChange(true)} type="button">미확인</button></div>
    <div className={styles.list}>{isLoading && <LoadingSkeleton label="알림을 불러오는 중" rows={4} />}{error && <p role="alert">{error.message}</p>}{!isLoading && !error && items.length === 0 && <p role="status">표시할 알림이 없습니다.</p>}{items.map((item) => <article className={styles.row} key={item.id}><div className={styles.time}>{formatTime(item.createdAt)}</div><div><div className={styles.title}><strong>{item.title}</strong><StatusBadge status={item.readAt ? "읽음" : "미확인"} /></div><span>{notificationCategoryLabel(item.category)}</span><p>{item.body}</p>{!item.readAt && <button className="ghost-button" disabled={pendingId === item.id} onClick={() => void onMarkRead(item.id)} type="button">{pendingId === item.id ? "처리 중" : "읽음으로 표시"}</button>}</div></article>)}</div>
  </Modal>;
}
