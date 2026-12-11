import { useEffect, useRef } from "react";
import type { ParentLinksWorkspace } from "../../entities/parent/view-state";
import { parentInstant } from "../../entities/parent/config";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { ParentLinkDialog } from "./ParentLinkDialog";
import styles from "./ParentLinksPanel.module.css";
export const parentLinkLabels = { ACTIVE: "사용 중", LOCKED: "잠김", EXPIRED: "만료", REVOKED: "폐기됨" };
export function ParentLinksPanel({ workspace }: { workspace: ParentLinksWorkspace }) {
  const { query, selected, select, setEnabled } = workspace;
  const opener = useRef<HTMLButtonElement | null>(null);
  const closeDetail = () => {
    select(null);
    requestAnimationFrame(() => { if (opener.current?.isConnected) opener.current.focus(); });
  };
  useEffect(() => { setEnabled(true); return () => setEnabled(false); }, [setEnabled]);
  return <section className={styles.panel} aria-label="학부모 링크 관리">
    <div className={styles.intro}><h2>학부모 링크</h2><p>학생별 보호자를 확인한 뒤 개인 링크를 발급합니다. 기존 링크 원문은 다시 조회할 수 없습니다.</p></div>
    {query.isLoading && <p role="status">링크 목록을 불러오는 중입니다.</p>}{query.error && <div role="alert"><p>링크 목록을 불러오지 못했어요. 권한과 연결 상태를 확인해 주세요.</p><button type="button" className="ghost-button" onClick={query.retry}>다시 불러오기</button></div>}
    {query.data && <p className={styles.count}>전체 {query.data.total}명</p>}<div className={styles.workspace}><div>{query.data && <><ul className={styles.list}>{query.data.items.map(item => <li key={item.studentId} data-selected={selected?.studentId === item.studentId}><div><strong>{item.studentName}</strong><StatusBadge status={item.link ? parentLinkLabels[item.link.status] : "미발급"} tone={item.link?.status === "EXPIRED" || item.link?.status === "LOCKED" ? "action" : "neutral"} />{item.link && <span>만료 {parentInstant(item.link.expiresAt, "Asia/Seoul")}</span>}{item.link && <small>인증 실패 {item.link.failedAttempts}회 · {item.link.lastVerifiedAt ? `최근 입장 확인 ${parentInstant(item.link.lastVerifiedAt, "Asia/Seoul")}` : "입장 확인 기록 없음"}</small>}</div><button type="button" className="ghost-button" disabled={workspace.pending || query.isLoading} onClick={event => { opener.current = event.currentTarget; select(item.studentId); }} aria-label={`${item.studentName} 학부모 링크 ${item.link ? "관리" : "발급"}`}>{item.link ? "관리" : "발급"}</button></li>)}</ul>{query.data.items.length === 0 && <p className={styles.empty}>링크를 발급할 학생이 없습니다.</p>}
      {query.data.total > query.data.size && <nav className={styles.pagination} aria-label="학부모 링크 페이지"><button type="button" className="ghost-button" disabled={query.page === 0 || query.isLoading || workspace.pending} onClick={() => query.setPage(query.page - 1)}>이전</button><span>{query.page + 1} / {Math.ceil(query.data.total / query.data.size)}</span><button type="button" className="ghost-button" disabled={(query.page + 1) * query.data.size >= query.data.total || query.isLoading || workspace.pending} onClick={() => query.setPage(query.page + 1)}>다음</button></nav>}</>}
    </div><div className={styles.detail}>{selected ? <ParentLinkDialog key={selected.studentId} workspace={workspace} student={selected} onClose={closeDetail} /> : <p className={styles.placeholder}>학생을 선택하면 이곳에서 링크 상태와 이력을 확인할 수 있습니다.</p>}</div></div>
  </section>;
}
