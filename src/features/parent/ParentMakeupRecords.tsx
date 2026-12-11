import { Link } from "react-router-dom";
import type { ParentMakeup } from "../../entities/parent/models";
import type { ParentPageResource } from "../../entities/parent/view-state";
import { parentDate, parentInstant } from "../../entities/parent/config";
import { StatusBadge, statusTone, type StatusTone } from "../../shared/ui/StatusBadge";
import { ParentPagination, ParentQueryState } from "./ParentQueryState";
import styles from "./ParentRecords.module.css";
const labels: Record<ParentMakeup["status"], [string, StatusTone]> = { REQUESTED: ["일정 확인 필요", "warn"], SCHEDULED: ["보강 예정", statusTone("보강 예정")], COMPLETED: ["보강 완료", "done"], SKIPPED: ["보강 미진행", "neutral"] };
export function ParentMakeupRecords({ query, timezone }: { query: ParentPageResource<ParentMakeup>; timezone: string }) {
  const active = query.data?.items.filter(item => item.status === "REQUESTED" || item.status === "SCHEDULED") ?? [];
  const historyDate = (item: ParentMakeup) => item.completedAt ?? item.scheduledAt ?? item.absentDate;
  const history = query.data?.items.filter(item => item.status === "COMPLETED" || item.status === "SKIPPED").sort((a, b) => Date.parse(historyDate(b)) - Date.parse(historyDate(a))) ?? [];
  return <section className={styles.section} aria-label="보강 기록"><h2>보강</h2><ParentQueryState query={query} label="보강을" />
    {query.data && <>{query.data.items.length === 0 ? <p className={styles.empty}>등록된 보강이 없습니다.</p> : <><h3>현재 필요한 보강</h3>{active.length === 0 && <p className={styles.meta}>현재 필요한 보강이 없습니다.</p>}<ul className={styles.list}>{active.map(item => <li className={styles.card} key={item.id}><div className={styles.row}><h3>{item.courseName}</h3><StatusBadge status={labels[item.status][0]} tone={labels[item.status][1]} /></div><p className={styles.meta}>{parentDate(item.absentDate)} · {item.absentSessionNumber}회차 결석</p>{item.scheduledAt && <p>보강 일정 {parentInstant(item.scheduledAt, timezone)}</p>}{item.replacementCourseName && <p>{item.replacementCourseName}</p>}{item.completedAt && <p className={styles.meta}>진행 완료 {parentInstant(item.completedAt, timezone)}</p>}{item.status === "REQUESTED" && <p>보강할 시간을 확인해 주세요. 나중에 선택해도 홈과 일정에 남아 있어요.</p>}{item.status === "REQUESTED" && <Link className={styles.textLink} to={`/parent/makeup/${item.id}`}>보강 시간 확인하기</Link>}</li>)}</ul>{history.length > 0 && <section aria-label="지난 보강"><h3>지난 보강</h3><p className={styles.meta}>이 페이지의 최근 기록부터 표시합니다.</p><ol className={styles.history}>{history.map(item => <li key={item.id}><div><time dateTime={historyDate(item)}>{item.completedAt || item.scheduledAt ? parentInstant(historyDate(item), timezone) : parentDate(item.absentDate)}</time><strong>{item.courseName}</strong><span className={styles.meta}>{parentDate(item.absentDate)} · {item.absentSessionNumber}회차 결석</span></div><StatusBadge status={labels[item.status][0]} tone={labels[item.status][1]} /></li>)}</ol></section>}</>}<ParentPagination query={query} /></>}
    <p className={styles.meta}>확정한 보강 일정 변경·취소는 학원으로 문의해 주세요.</p>
  </section>;
}
