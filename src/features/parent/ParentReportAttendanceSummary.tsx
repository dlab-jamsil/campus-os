import type { ParentReportAttendance } from "../../entities/parent/models";
import { parentDate } from "../../entities/parent/config";
import styles from "./ParentReportContent.module.css";

const statuses = { PRESENT: "출석", LATE: "지각", ABSENT: "결석", NOT_ARRIVED: "미확인" } as const;

/** Attendance frozen at publication. Shared by the section report and the ATTENDANCE block. Optional counts are hidden at 0. */
export function ParentReportAttendanceSummary({ summary: a }: { summary: ParentReportAttendance }) {
  return <>
    <p className={styles.meta}>{parentDate(a.from)}–{parentDate(a.through)}</p>
    <dl className={styles.stats}>{([["전체", a.total, true], ["출석", a.present, true], ["지각", a.late, true], ["결석", a.absent, true], ["미확인", a.unconfirmed, false], ["보강 예정", a.scheduledMakeups, false], ["보강 완료", a.completedMakeups, false]] as const).filter(([, count, always]) => always || count > 0).map(([label, count]) => <div key={label}><dt>{label}</dt><dd>{count}회</dd></div>)}</dl>
    {a.entries.length > 0 && <details><summary data-disclosure="">출결 상세 기록</summary><ul>{a.entries.map((entry, index) => <li key={`${entry.date}:${entry.sessionNumber}:${index}`}>{parentDate(entry.date)} · {entry.sessionNumber}회차 · {statuses[entry.status]}{entry.makeupStatus && ` · ${entry.makeupStatus === "COMPLETED" ? "보강 완료" : "보강 예정"}`}</li>)}</ul></details>}
  </>;
}
