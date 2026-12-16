import type { ParentReport } from "../../entities/parent/models";
import { parentDate } from "../../entities/parent/config";
import { reportSectionLabels } from "../../entities/portal-report/models";
import { ParentWorkCard } from "./ParentWorkCard";
import styles from "./ParentReportContent.module.css";

export function ParentReportContent({ report, timezone, onRefresh }: { report: ParentReport; timezone: string; onRefresh: () => void }) {
  if (report.kind === "LEGACY_FEEDBACK") return <section className={styles.content}><h4>지난 피드백(이전 형식)</h4><p>{report.body}</p></section>;
  const a = report.attendanceSummary;
  const statuses = { PRESENT: "출석", LATE: "지각", ABSENT: "결석", NOT_ARRIVED: "미확인" };
  return <div className={styles.content}>
    {report.sections && (Object.keys(reportSectionLabels) as Array<keyof typeof reportSectionLabels>).map(key => <section key={key}><h4>{reportSectionLabels[key]}</h4><p>{report.sections![key]}</p></section>)}
    {a && <section><h4>출결 요약</h4><p className={styles.meta}>{parentDate(a.from)}–{parentDate(a.through)}</p><dl className={styles.stats}>{[["전체", a.total], ["출석", a.present], ["지각", a.late], ["결석", a.absent], ["미확인", a.unconfirmed], ["보강 예정", a.scheduledMakeups], ["보강 완료", a.completedMakeups]].map(([label, count]) => <div key={label}><dt>{label}</dt><dd>{count}회</dd></div>)}</dl><details><summary data-disclosure="">출결 상세 기록</summary><ul>{a.entries.map((entry, index) => <li key={`${entry.date}:${entry.sessionNumber}:${index}`}>{parentDate(entry.date)} · {entry.sessionNumber}회차 · {statuses[entry.status]}{entry.makeupStatus && ` · ${entry.makeupStatus === "COMPLETED" ? "보강 완료" : "보강 예정"}`}</li>)}</ul></details></section>}
    {report.approvedWorks.length > 0 && <section><h4>함께 보는 작품</h4><div className={styles.works}>{report.approvedWorks.map(work => <ParentWorkCard key={work.id} work={work} timezone={timezone} onRefresh={onRefresh} />)}</div></section>}
  </div>;
}
