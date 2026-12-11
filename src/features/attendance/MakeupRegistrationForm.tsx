import { useEffect, useState } from "react";
import type { AttendanceRow, MakeupRow } from "../../entities/models";
import type { MakeupSelectionActions } from "../../entities/attendance/makeup-selection";
import type { ScheduleSession } from "../../entities/schedule/api/schedule-mapper";
import { makeupError } from "./makeup-error";
import styles from "./MakeupScheduleModal.module.css";

export function MakeupRegistrationForm({ actions, sourceDate, makeup, version, disabled, onRegister }: {
  actions: MakeupSelectionActions; sourceDate: string; makeup?: MakeupRow; version?: number; disabled: boolean;
  onRegister: (source: AttendanceRow, sessionId: string, reason: string, sendNotice: boolean, version?: number) => void;
}) {
  const [sources, setSources] = useState<AttendanceRow[]>([]);
  const [sourceId, setSourceId] = useState("");
  const [date, setDate] = useState(sourceDate);
  const [sessions, setSessions] = useState<ScheduleSession[]>([]);
  const [sessionId, setSessionId] = useState("");
  const [reason, setReason] = useState("");
  const [sendNotice, setSendNotice] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true); setError(""); setSessionId("");
    Promise.all([actions.attendance(sourceDate), actions.sessions(date)]).then(([rows, result]) => {
      if (!active) return;
      const available = rows.filter(row => row.studentId && row.sessionId && row.enrollmentId && row.courseId && (makeup
        ? row.id === makeup.attendanceId || row.enrollmentId === makeup.enrollmentId && row.studentId === makeup.studentId
        : row.status === "결석" || row.status === "미도착" && new Date(`${sourceDate}T${row.scheduledAt}:00+09:00`).getTime() > Date.now()));
      setSources(available); setSourceId(current => available.some(row => row.id === current) ? current : available[0]?.id ?? ""); setSessions(result);
    }).catch(error => { if (active) setError(makeupError(error)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [actions, sourceDate, date, makeup, retry]);
  const source = sources.find(row => row.id === sourceId);
  const options = sessions.filter(session => session.courseId === source?.courseId && session.id !== source?.sessionId && session.status === "scheduled" && !session.roster.some(student => student.id === source?.studentId));
  return <div className={styles.section}>
    <p>같은 과정의 다른 반·강사 수업에도 바로 등록할 수 있습니다. 원래 수업보다 앞선 날짜를 선택하면 당겨서 보강합니다.</p>
    <div className={styles.formGrid}>
      <label><span>원래 수업 · {sourceDate}</span><select disabled={disabled || loading} value={sourceId} onChange={event => { setSourceId(event.target.value); setSessionId(""); }}><option value="">수업 선택</option>{sources.map(row => <option key={row.id} value={row.id}>{row.student} · {row.course} · {row.scheduledAt}</option>)}</select></label>
      <label><span>보강 날짜</span><input type="date" value={date} disabled={disabled} onChange={event => { if (event.target.value) setDate(event.target.value); }} /></label>
    </div>
    {loading ? <p role="status">수업 회차를 불러오는 중입니다.</p> : error ? <div role="alert">{error}<button type="button" onClick={() => setRetry(value => value + 1)}>다시 불러오기</button></div> : <>
      {!sources.length && <p role="status">등록 가능한 원래 수업이 없습니다. 출결 날짜와 담당 수업을 확인해 주세요.</p>}
      {source && !options.length && <p role="status">이 날짜에 등록 가능한 같은 과정의 수업이 없습니다. 다른 날짜를 선택해 주세요.</p>}
      <label className={styles.field}><span>실제 보강 회차</span><select disabled={disabled} value={sessionId} onChange={event => setSessionId(event.target.value)}><option value="">회차 선택</option>{options.map(session => <option key={session.id} value={session.id}>{session.startsAt.slice(0, 5)}–{session.endsAt.slice(0, 5)} · {session.className} · {session.instructor?.name ?? "미배정"} · {session.room || "교실 미정"}</option>)}</select></label>
    </>}
    {date < sourceDate && <p className={styles.note}>당겨서 보강 · 원래 수업의 출결은 미리 완료하지 않습니다.</p>}
    <label className={styles.field}><span>등록 사유</span><textarea maxLength={500} value={reason} disabled={disabled} onChange={event => setReason(event.target.value)} /></label>
    <label className={styles.noticeOption}><input type="checkbox" checked={sendNotice} disabled={disabled} onChange={event => setSendNotice(event.target.checked)} />대표 보호자에게 확정 일정 문자 요청</label>
    <button className="primary-button" type="button" disabled={disabled || loading || !!error || !source || !sessionId || !reason.trim()} onClick={() => source && onRegister(source, sessionId, reason, sendNotice, version)}>보강 확정</button>
  </div>;
}
