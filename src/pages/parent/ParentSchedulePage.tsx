import { parentDate, parentInstant } from "../../entities/parent/config";
import type { ParentMakeup, ParentScheduleEntry } from "../../entities/parent/models";
import type { ParentPageResource } from "../../entities/parent/view-state";
import { ParentMakeupRecords } from "../../features/parent/ParentMakeupRecords";
import { ParentPagination, ParentQueryState } from "../../features/parent/ParentQueryState";
import { StatusBadge, statusTone } from "../../shared/ui/StatusBadge";
import styles from "./ParentSchedulePage.module.css";
const kinds = { REGULAR: "정규 수업", MAKEUP: "보강", TEST: "시험" };
const meanings = { START: "시작", AVAILABLE_FROM: "응시 가능", DUE_AT: "응시 마감" };
export function ParentSchedulePage({ schedule, makeups, timezone }: { schedule: ParentPageResource<ParentScheduleEntry>; makeups: ParentPageResource<ParentMakeup>; timezone: string }) {
  return <div className={styles.page}><section><h2>수업과 시험 일정</h2><p className={styles.meta}>지난 30일부터 앞으로 90일까지의 일정입니다.{timezone !== "Asia/Seoul" && " 현지 시간 기준"}</p><ParentQueryState query={schedule} label="일정을" />{schedule.data && <>{schedule.data.items.length === 0 ? <p className={styles.empty}>이 기간에 등록된 일정이 없습니다.</p> : <ul className={styles.list}>{[...schedule.data.items].sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt) || a.key.localeCompare(b.key)).map(item => <li className={styles.event} key={item.key}><div className={styles.heading}><span>{kinds[item.kind]}</span>{item.kind === "MAKEUP" && <StatusBadge status={item.status === "COMPLETED" ? "보강 완료" : "보강 예정"} tone={item.status === "COMPLETED" ? "done" : statusTone("보강 예정")} />}</div><h3>{item.title}</h3><p>{meanings[item.timeMeaning]} · {parentInstant(item.startsAt, timezone)}</p>{item.endsAt && <p className={styles.meta}>종료 · {parentInstant(item.endsAt, timezone)}</p>}{item.room && <p className={styles.meta}>{item.room}</p>}{item.absentDate && <p className={styles.meta}>{parentDate(item.absentDate)} 결석 수업의 보강</p>}{item.kind === "TEST" && <p className={styles.meta}>시험에 응시할 수 있는 기간 안내입니다.</p>}</li>)}</ul>}<ParentPagination query={schedule} /></>}</section><ParentMakeupRecords query={makeups} timezone={timezone} /></div>;
}
