import type { StudentProfileRecords as Records } from "../../entities/student/api/student-profile-repository";
import { Pagination } from "../../shared/ui/Pagination";
import styles from "./StudentProfileRecords.module.css";

export type StudentProfileRecordsQuery = { data: Records; isLoading: boolean; error: Error | null; retry: () => void; setPage: (page: number) => void };
const labels: Record<string, string> = { PRESENT: "출석", ABSENT: "결석", LATE: "지각", EXCUSED: "출석 인정", UNCHECKED: "미확인", NOT_ARRIVED: "미등원", REQUESTED: "보강 요청", SCHEDULED: "보강 예정", COMPLETED: "보강 완료", CANCELLED: "취소", SKIPPED: "보강 안 함" };
export function StudentProfileRecords({ title, query }: { title: string; query: StudentProfileRecordsQuery }) {
  return <section className={styles.panel} aria-label={title}>
    <header><h3>{title}</h3><span>{query.data.totalElements}건</span></header>
    {query.isLoading ? <p role="status">{title}을 불러오는 중입니다.</p> : query.error ? <div role="alert"><p>{query.error.message}</p><button className="ghost-button" type="button" onClick={query.retry}>다시 불러오기</button></div> : query.data.items.length === 0 ? <p>등록된 {title}이 없습니다.</p> : <ul>{query.data.items.map(item => <li key={item.id}>
      <div><time dateTime={item.date}>{item.date.length > 10 ? new Date(item.date).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" }) : item.date}</time>{item.status && <strong>{labels[item.status] ?? item.status}</strong>}</div>
      <span>{item.course} · {item.author ?? "담당자 미등록"}</span><p>{item.body}</p>
    </li>)}</ul>}
    <Pagination label={`${title} 페이지`} disabled={query.isLoading} page={query.data.page} totalPages={query.data.totalPages} onPageChange={query.setPage} />
  </section>;
}
