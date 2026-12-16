import { RefreshCw } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import type { TeacherHomeWorkflow, TeacherSession } from "../../entities/class-log/models";
import { LoadingSkeleton } from "../../shared/ui/LoadingSkeleton";
import styles from "./MissingClassLogsPanel.module.css";

export function MissingClassLogsPanel({ workflow, onOpen }: { workflow: TeacherHomeWorkflow; onOpen: (session: TeacherSession) => void }) {
  const { query } = workflow;
  if (!workflow.available.records) return null;
  return <section aria-label="기록 안 쓴 수업" className={styles.panel}>
    <div className={styles.heading}><h2>기록 안 쓴 수업</h2><IconButton label="목록 새로고침" disabled={query.isLoading} onClick={query.retry} type="button"><RefreshCw aria-hidden="true" size={18} /></IconButton></div>
    {query.isLoading ? <LoadingSkeleton label="미작성 수업을 불러오는 중" rows={2} /> : query.error ? <p role="alert">미작성 수업을 불러오지 못했습니다. 목록을 새로고침해 주세요.</p> : query.data.items.length === 0 ? <p role="status">현재 학기에 기록 안 쓴 수업이 없습니다.</p> : <ul>
      {query.data.items.map(item => <li key={item.sessionId}><div><strong>{item.className}</strong><span>{item.date} · {item.startsAt.slice(0, 5)}–{item.endsAt.slice(0, 5)}</span><span>출석 {item.presentCount} · 지각 {item.lateCount} · 결석 {item.absentCount} · 미확인 {item.unconfirmedCount}</span></div><button className="ghost-button" onClick={() => onOpen({ id: item.sessionId, classId: item.classId, course: item.className, date: item.date, startsAt: item.startsAt, endsAt: item.endsAt, time: `${item.startsAt.slice(0, 5)} ~ ${item.endsAt.slice(0, 5)}`, room: "강의실 정보 없음", roster: [] })} type="button">기록 쓰기</button></li>)}
    </ul>}
    {query.data.totalPages > 1 && <div className={styles.pagination}><button className="ghost-button" disabled={query.isLoading || query.data.page === 0} onClick={() => query.setPage(query.data.page - 1)} type="button">이전 수업</button><span>{query.data.page + 1}/{query.data.totalPages}페이지</span><button className="ghost-button" disabled={query.isLoading || query.data.page + 1 >= query.data.totalPages} onClick={() => query.setPage(query.data.page + 1)} type="button">다음 수업</button></div>}
  </section>;
}
