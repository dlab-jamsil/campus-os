import type { ParentReport } from "../../entities/parent/models";
import { reportSectionLabels } from "../../entities/portal-report/models";
import { ParentReportAttendanceSummary } from "./ParentReportAttendanceSummary";
import { ParentReportBlocks } from "./ParentReportBlocks";
import { ParentWorkCard } from "./ParentWorkCard";
import styles from "./ParentReportContent.module.css";

/** One shared report: legacy feedback body, three-section report, or template blocks (schemaVersion 2). */
export function ParentReportContent({ report, timezone, onRefresh }: { report: ParentReport; timezone: string; onRefresh: () => void }) {
  if (report.kind === "LEGACY_FEEDBACK") return <section className={styles.content}><h4>선생님 피드백</h4><p>{report.body}</p></section>;
  if (report.blockContent) return <div className={styles.content} data-report-format="blocks"><ParentReportBlocks report={report} content={report.blockContent} timezone={timezone} onRefresh={onRefresh} /></div>;
  const a = report.attendanceSummary;
  return <div className={styles.content}>
    {report.sections && (Object.keys(reportSectionLabels) as Array<keyof typeof reportSectionLabels>).map(key => <section key={key}><h4>{reportSectionLabels[key]}</h4><p>{report.sections![key]}</p></section>)}
    {a && <section><h4>출결 요약</h4><ParentReportAttendanceSummary summary={a} /></section>}
    {report.approvedWorks.length > 0 && <section><h4>함께 보는 작품</h4><div className={styles.works}>{report.approvedWorks.map(work => <ParentWorkCard key={work.id} work={work} timezone={timezone} onRefresh={onRefresh} headingLevel={5} />)}</div></section>}
  </div>;
}
