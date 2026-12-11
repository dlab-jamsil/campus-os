import { parentDate } from "../../entities/parent/config";
import type { ParentAttendance as Attendance } from "../../entities/parent/models";
import type { ParentPageResource } from "../../entities/parent/view-state";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { ParentPagination, ParentQueryState } from "./ParentQueryState";
import styles from "./ParentRecords.module.css";
const labels = { PRESENT: "출석", LATE: "지각", ABSENT: "결석", NOT_ARRIVED: "미확인" };
export function ParentAttendance({ query }: { query: ParentPageResource<Attendance> }) {
  return <div className={styles.section}><p className={styles.meta}>학원에서 기록한 전체 출결입니다. 개별 리포트의 학기별 집계와 다를 수 있습니다.</p><ParentQueryState query={query} label="출결을" />{query.data && <>{query.data.items.length === 0 ? <p>등록된 출결이 없습니다.</p> : <ul className={styles.list}>{query.data.items.map(item => <li className={styles.card} key={item.id}><div className={styles.row}><strong>{parentDate(item.date)} {item.startsAt.slice(0, 5)}</strong><StatusBadge status={labels[item.status]} /></div><p>{item.courseName} · {item.sessionNumber}회차</p></li>)}</ul>}<ParentPagination query={query} /></>}</div>;
}
