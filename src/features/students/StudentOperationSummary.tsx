import type { OperationAttendance, OperationQuery, OperationSummaries, SemesterProgress } from "../../entities/student/api/student-operation-repository";
import { isApiError } from "../../shared/api/api-error";
import type { PlannedAbsence } from "../../entities/attendance/planned-absence";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import styles from "./StudentOperationSummary.module.css";

export function OperationFailure({ error, onRetry }: { error: Error; onRetry: () => void }) {
  const status = isApiError(error) ? error.status : undefined;
  const message = status === 401 ? "로그인이 만료되었습니다. 다시 로그인해 주세요." : status === 403 ? "요약을 볼 권한이 없습니다." : status === 404 ? "학기 또는 학생을 찾을 수 없거나 접근할 수 없습니다." : status === 500 ? "서버에서 요약을 불러오지 못했습니다." : "요약을 불러오지 못했습니다. 연결을 확인해 주세요.";
  return <div className={styles.failure} role="alert"><span>{message}</span><button className="ghost-button" onClick={onRetry} type="button">요약 다시 불러오기</button></div>;
}
export function AttendanceCounts({ value }: { value: OperationAttendance }) {
  return <span className={styles.counts}><strong>정규 수업 {value.denominator}회</strong><span>출석 {value.present} · 지각 {value.late}</span><span>결석 {value.absent} · 미도착 {value.notArrived}</span></span>;
}
export function SemesterWeeks({ value }: { value: SemesterProgress }) {
  return <div className={styles.weeks}><strong>학기 {value.currentWeek} / {value.totalWeeks}주</strong><span>{value.startDate} ~ {value.endDate}</span><small>달력 기준 주차이며 휴원 기간과 수업 회차는 반영하지 않습니다.</small></div>;
}
const weekday = new Intl.DateTimeFormat("ko-KR", { weekday: "short", timeZone: "UTC" });
const sessionDay = (date: string) => { const [, month, day] = date.split("-"); return `${Number(month)}월 ${Number(day)}일(${weekday.format(new Date(`${date}T00:00:00Z`))})`; };

/** 보호자가 미리 알린 결석. 출결 상태가 아니므로 출결 숫자와 섞지 않고 따로 보여 준다. */
export function PlannedAbsenceList({ query }: { query: OperationQuery<PlannedAbsence[]> }) {
  if (query.error) return <div className={styles.failure} role="alert"><span>결석 예정을 불러오지 못했습니다.</span><button className="ghost-button" onClick={query.retry} type="button">결석 예정 다시 불러오기</button></div>;
  const items = query.data ?? [];
  if (items.length === 0) return null;
  return <div className={styles.planned}>
    <h4>결석 예정 {items.length}건</h4>
    <ul>{items.map(item => <li key={item.id}>
      <StatusBadge status="결석 예정" />
      <span><strong>{sessionDay(item.session.date)} {item.session.startsAt}</strong> · {item.session.courseName}</span>
      <small>{item.reason} · {item.createdByName} 등록</small>
    </li>)}</ul>
  </div>;
}

export function StudentOperationSummary({ query, plannedAbsences, weeksOnly = false }: { query: OperationQuery<OperationSummaries>; plannedAbsences?: OperationQuery<PlannedAbsence[]>; weeksOnly?: boolean }) {
  const item = query.data?.items[0];
  return <section className={styles.panel} aria-label={weeksOnly ? "학기 주차 요약" : "현재 학기 운영 요약"}>
    <h3>{weeksOnly ? "학기 주차" : "현재 학기 운영 요약"}</h3>
    {query.data?.scope === "ASSIGNED" && <p>담당 학생 기준</p>}
    {query.isLoading ? <p role="status">요약을 불러오고 있습니다.</p> : query.error ? <OperationFailure error={query.error} onRetry={query.retry} /> : !item ? <p>{query.data ? "해당 학기에 수강 이력이 없습니다." : "현재 학기를 확인한 뒤 요약을 표시합니다."}</p> : <>
      {!weeksOnly && <><p>최근 4주 · {item.attendanceSummary.from} ~ {item.attendanceSummary.to}</p><AttendanceCounts value={item.attendanceSummary} /><p>미작성 피드백 {item.unwrittenFeedbackCount}건 <small>· 작성 기한이 된 항목</small></p></>}
      {item.semesterAttendance && <p><strong>이번 학기 출석 {item.semesterAttendance.present + item.semesterAttendance.late}/{item.semesterAttendance.denominator}회</strong><small> · 지각 포함</small></p>}
      <SemesterWeeks value={item.semesterProgress} />
    </>}
    {!weeksOnly && plannedAbsences && <PlannedAbsenceList query={plannedAbsences} />}
  </section>;
}
