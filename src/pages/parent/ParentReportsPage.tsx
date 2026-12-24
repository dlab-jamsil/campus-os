import { ParentReportContent } from "../../features/parent/ParentReportContent";
import { useRef, useState } from "react";
import { parentDate, parentInstant, parentReportPhaseLabels } from "../../entities/parent/config";
import { attainmentShort } from "../../entities/parent/report-block-config";
import type { ParentReport, ParentReportPlan } from "../../entities/parent/models";
import type { ParentPageResource } from "../../entities/parent/view-state";
import { ParentPagination, ParentQueryState } from "../../features/parent/ParentQueryState";
import { ParentReportPrintAction } from "../../features/parent/ParentReportPrintAction";
import { Modal } from "../../shared/ui/Modal";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import styles from "./ParentReportsPage.module.css";
import print from "./ParentReportPrint.module.css";

type Props = { reports: ParentPageResource<ParentReport>; plans: ParentPageResource<ParentReportPlan>; latest: ParentReport | null; timezone: string; openList: boolean; studentName: string; campusName: string };
export function ParentReportsPage({ reports, plans, latest, timezone, openList, studentName, campusName }: Props) {
  const [selected, setSelected] = useState<ParentReport | null>(latest), [listOpen, setListOpen] = useState(openList);
  const reportRef = useRef<HTMLElement>(null);
  // Prefer the freshest copy so re-read signed media URLs reach the open report.
  const active = (selected && reports.data?.items.find(report => report.id === selected.id)) ?? selected ?? reports.data?.items[0] ?? null;
  return <div className={`${styles.page} ${print.page}`}>
    <div className={styles.heading}><h2>학습 리포트</h2><button className="ghost-button" type="button" onClick={() => setListOpen(true)}>리포트 선택</button></div>
    <ParentQueryState query={reports} label="리포트를" />
    {active ? <article ref={reportRef} className={`${styles.report} ${print.document}`}>
      {/* The shell header (student, campus) is not printed, so the paper copy names the student here. */}
      <p className={print.owner}>{[campusName, studentName].filter(Boolean).join(" · ")}</p>
      <p className={styles.meta}>{active.semesterName} · {active.courseName}</p><h3>{parentReportPhaseLabels[active.phase]} 리포트</h3><p className={styles.meta}>{active.authorName} 선생님 · {parentInstant(active.sharedAt, timezone)} 공유</p>
      <ParentReportPrintAction key={active.id} target={reportRef} fileName={[studentName, active.semesterName, `${parentReportPhaseLabels[active.phase]} 리포트`].filter(Boolean).join(" ")} />
      <ParentReportContent report={active} timezone={timezone} onRefresh={reports.retry} />
    </article> : !reports.isLoading && !reports.error && <div className={styles.empty}><h3>공유된 리포트가 아직 없어요</h3><p>선생님이 검토해 공유한 리포트를 이곳에서 읽을 수 있어요.</p></div>}
    <section className={styles.plans}><h3>다음 리포트 안내</h3><ParentQueryState query={plans} label="리포트 일정을" />{plans.data && <>{plans.data.items.length === 0 ? <p className={styles.meta}>등록된 공유 예정일이 없습니다.</p> : <ul>{plans.data.items.map(plan => <li key={`${plan.semesterId}-${plan.courseId}-${plan.phase}`}><StatusBadge status="준비 중" /><strong>{plan.semesterName} · {plan.courseName} · {parentReportPhaseLabels[plan.phase]}</strong><span>{plan.dueDate ? `${parentDate(plan.dueDate)} 공유 예정` : "공유 예정일 미정"}</span>{plan.dueDate && <p className={styles.meta}>공유 예정일에 이곳에서 확인해 주세요.</p>}</li>)}</ul>}<ParentPagination query={plans} /></>}</section>
    {listOpen && <Modal className={print.picker} placement="bottom" title="리포트 선택" onClose={() => setListOpen(false)}><ParentQueryState query={reports} label="리포트를" />{reports.data && <><ul className={styles.options}>{reports.data.items.map(report => <li key={report.id}><button type="button" aria-pressed={active?.id === report.id} onClick={() => { setSelected(report); setListOpen(false); }}><strong>{report.semesterName} · {parentReportPhaseLabels[report.phase]}</strong><span>{[report.courseName, report.kind === "LEGACY_FEEDBACK" ? "선생님 피드백" : null, report.blockContent?.attainment ? attainmentShort(report.blockContent.attainment) : null].filter(Boolean).join(" · ")}</span><span className={styles.meta}>{report.authorName} 선생님 · {parentInstant(report.sharedAt, timezone)} 공유</span></button></li>)}</ul>{reports.data.items.length === 0 && <p>공유된 리포트가 없습니다.</p>}<ParentPagination query={reports} /></>}<ul className={styles.options}>{plans.data?.items.map(plan => <li key={`${plan.semesterId}:${plan.courseId}:${plan.phase}`}><strong>{plan.semesterName} · {plan.courseName}</strong><p>{plan.dueDate ? `${parentDate(plan.dueDate)} 공유 예정` : "공유 예정일 미정"} · 준비 중</p></li>)}</ul><p className={styles.meta}>준비 중인 리포트는 공유 후 읽을 수 있어요.</p></Modal>}
  </div>;
}
