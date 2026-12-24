import { currentNodes } from "../../entities/curriculum/current-nodes";
import { useState } from "react";
import { Link } from "react-router-dom";
import { parentDate, parentInstant, parentReportPhaseLabels } from "../../entities/parent/config";
import { attainmentSentence, parentReportExcerpt } from "../../entities/parent/report-block-config";
import type { ParentAttendance as Attendance, ParentMakeup, ParentSummary } from "../../entities/parent/models";
import type { ParentBoard, ParentPageResource, ParentResource } from "../../entities/parent/view-state";
import { ParentAttendance } from "../../features/parent/ParentAttendance";
import { ParentMakeupGuidance } from "../../features/parent/ParentMakeupGuidance";
import { ParentQueryState } from "../../features/parent/ParentQueryState";
import { Modal } from "../../shared/ui/Modal";
import styles from "./ParentHomePage.module.css";

type Props = { guidanceScope: string | null; summary: ParentSummary; curriculum: ParentResource<ParentBoard>; attendance: ParentPageResource<Attendance>; makeups: ParentPageResource<ParentMakeup> };
export function ParentHomePage({ guidanceScope, summary, curriculum, attendance, makeups }: Props) {
  const [showAttendance, setShowAttendance] = useState(false);
  const report = summary.latestReport, plan = summary.nextReport, next = summary.nextClass;
  const scheduled = makeups.data?.items.filter(item => item.status === "SCHEDULED") ?? [];
  const personal = curriculum.data, ids = currentNodes(personal?.position), courses = personal?.board?.content.courses.filter(c => ids.includes(c.id)), following = personal?.board?.content.courses.find(c => c.id === personal.position.nextNodeId && !ids.includes(c.id));
  return <div className={styles.page}>
    <section className={styles.report}><h2>{report ? `${report.semesterName} ${parentReportPhaseLabels[report.phase]} 리포트` : "리포트를 준비하고 있어요"}</h2>
      {report ? <><p>{report.courseName} · {report.authorName} 선생님</p>{report.blockContent?.attainment && <p className={styles.attainment}>{attainmentSentence(report.blockContent.attainment)}</p>}<p className={styles.excerpt}>{parentReportExcerpt(report)}</p><Link className="primary-button button-brand" to="/parent/reports">이 리포트 읽기</Link></> : <><p>{plan ? `${plan.semesterName} · ${plan.courseName} · ${parentReportPhaseLabels[plan.phase]}` : "선생님이 검토해 공유하면 이곳에서 읽을 수 있어요."}</p>{plan && <p>{plan.dueDate ? `${parentDate(plan.dueDate)} 공유 예정` : "공유 예정일 미정"}</p>}</>}
      <Link className={styles.textLink} to="/parent/reports" state={{ openList: true }}>지난 리포트 보기</Link>
    </section>
    <section className={styles.card}><div className={styles.heading}><h2>출결</h2><button type="button" onClick={() => setShowAttendance(true)}>전체 기록 보기</button></div><p className={styles.meta}>전체 수업 기록 {summary.attendance.total}회</p><dl className={styles.stats}><div><dt>출석</dt><dd>{summary.attendance.present}</dd></div><div><dt>지각</dt><dd>{summary.attendance.late}</dd></div><div><dt>결석</dt><dd>{summary.attendance.absent}</dd></div></dl>{summary.attendance.unconfirmed > 0 && <p className={styles.meta}>아직 확인하지 않은 기록 {summary.attendance.unconfirmed}회</p>}</section>
    <section className={styles.card}><h2>다음 수업</h2>{next ? <><strong>{parentDate(next.date)} {next.startsAt.slice(0, 5)}–{next.endsAt.slice(0, 5)}</strong><p>{next.courseName}{next.room ? ` · ${next.room}` : ""}</p>{next.instructorName && <p className={styles.meta}>{next.instructorName} 선생님</p>}</> : <p>예정된 정규 수업이 없습니다.</p>}<Link className={styles.textLink} to="/parent/schedule">전체 일정 보기</Link></section>
    {summary.requestedMakeups > 0 && (!makeups.isLoading || makeups.data) && <ParentMakeupGuidance scope={guidanceScope} requestedIds={!makeups.isLoading && !makeups.error && makeups.data ? makeups.data.items.filter(item => item.status === "REQUESTED").map(item => item.id) : null} count={summary.requestedMakeups} />}
    {summary.scheduledMakeups > 0 && <section className={styles.card} aria-label="보강 예정">
      <h2>보강 예정 · {summary.scheduledMakeups}건</h2>
      {scheduled.map(item => <p className={styles.scheduled} key={item.id}>
        {item.scheduledAt && <><time dateTime={item.scheduledAt}>{parentInstant(item.scheduledAt, summary.timezone, "h23")}</time> · </>}
        {item.replacementCourseName || item.courseName}
      </p>)}
      {scheduled.length < summary.scheduledMakeups && <Link className={styles.textLink} to="/parent/schedule">보강 일정 보기</Link>}
      <p className={styles.meta}>확정한 보강 일정 변경·취소는 학원으로 문의해 주세요.</p>
    </section>}
    {makeups.error && <ParentQueryState query={makeups} label="보강을" />}
    <section className={styles.card}><h2>지금 배우는 과정</h2><ParentQueryState query={curriculum} label="커리큘럼을" />{courses?.length ? <>{courses.map(current => <div key={current.id}><strong>{current.title}</strong><p>{current.id === personal?.position.currentNodeId && personal.position.currentStageIndex != null ? current.stages?.[personal.position.currentStageIndex]?.name : current.subtitle}</p></div>)}{following && <p className={styles.meta}>다음 과정 {following.title}</p>}</> : !curriculum.isLoading && !curriculum.error && <p>현재 과정 안내를 준비하고 있어요.</p>}<Link className={styles.textLink} to="/parent/curriculum">배우는 내용 보기</Link></section>
    {showAttendance && <Modal title="전체 출결 기록" placement="bottom" onClose={() => setShowAttendance(false)}><ParentAttendance query={attendance} /></Modal>}
  </div>;
}
