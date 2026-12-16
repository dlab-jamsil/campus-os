import { RefreshCw } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import type { AccountChange, AccountHistoryPage } from "../../entities/account/api/account-history-repository";
import { Pagination } from "../../shared/ui/Pagination";
import styles from "./AccountHistoryPanel.module.css";

export type AccountHistory = { data: AccountHistoryPage; error: Error | null; isLoading: boolean; enabled: boolean; setEnabled: (enabled: boolean) => void; setPage: (page: number) => void; retry: () => void };
const labels: Record<AccountChange["action"], string> = { CREATED: "계정 추가", ISSUED: "계정 발급", LOGIN_ID_CHANGED: "아이디 변경", PASSWORD_REISSUED: "비밀번호 재발급", LOCKED: "잠금", UNLOCKED: "잠금 해제", DELETED: "계정 삭제" };
export function AccountHistoryPanel({ history }: { history: AccountHistory }) {
  const { data, error, isLoading } = history;
  return <section className={styles.panel} aria-label="계정 변경 이력">
    <div className={styles.heading}><h2>계정 변경 이력</h2><IconButton label="새로고침" disabled={isLoading} onClick={history.retry} type="button"><RefreshCw aria-hidden="true" size={17} /></IconButton></div>
    {isLoading && <p role="status">변경 이력을 불러오고 있습니다.</p>}
    {error && <p role="alert">{error.message} <button className="ghost-button" onClick={history.retry} type="button">다시 불러오기</button></p>}
    {!isLoading && !error && data.items.length === 0 && <p>기록된 변경 이력이 없습니다.</p>}
    <ol className={styles.list}>{data.items.map((item) => <li key={item.id}>
      <div><strong>{labels[item.action]}</strong><time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}</time></div>
      <p>{item.previousLoginId ? `${item.previousLoginId} → ${item.loginId}` : item.loginId}</p>
      <span>처리자 {item.changedByName}</span>
    </li>)}</ol>
    <Pagination label="계정 변경 이력 페이지" page={data.page} totalPages={data.totalPages} onPageChange={history.setPage} />
  </section>;
}
