import { useContext, useRef, useState } from "react";
import { ClassLink, CourseLink, InstructorLink, regularClasses, slotLabel, StudyContext, weekday } from "../../entities/StudyLinks";
import type { StudentDetail } from "../../entities/student/api/student-directory-mapper";
import type { ScheduleSession } from "../../entities/schedule/api/schedule-mapper";
import { getKoreaDateTimeParts } from "../../shared/lib/korea-date";
import { Modal } from "../../shared/ui/Modal";
import styles from "./StudentEnrollments.module.css";

type Enrollment = StudentDetail["enrollments"][number];

function overlaps(a: ScheduleSession, b: ScheduleSession) {
  const x = a.classSlot ?? a, y = b.classSlot ?? b;
  return weekday(a) === weekday(b) && x.startsAt < y.endsAt && y.startsAt < x.endsAt;
}

export function StudentEnrollments({ student }: { student: Pick<StudentDetail, "id" | "name" | "enrollments"> }) {
  const { sessions, write, teacherId } = useContext(StudyContext);
  const [source, setSource] = useState<Enrollment | null>();
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const retry = useRef({ signature: "", key: "" });
  const classes = regularClasses(sessions);
  const current = student.enrollments;
  const active = classes.filter(item => current.some(row => row.classId === item.classId));
  const options = classes.filter(item => item.status === "scheduled" && (!teacherId || teacherId === item.instructor?.id)
    && !current.some(row => row.classId === item.classId))
    .sort((a,b) => Number(b.courseId === source?.courseId) - Number(a.courseId === source?.courseId) || a.className.localeCompare(b.className,"ko"));
  const selected = options.find(item => item.classId === target);
  const conflict = selected && active.find(item => item.classId !== source?.classId && overlaps(item, selected));
  const start = (item: Enrollment | null) => {
    setSource(item); setTarget(""); setError(""); setNotice("");
    retry.current = { signature: "", key: "" };
  };
  const today = getKoreaDateTimeParts().date;
  const save = async () => {
    if (!write || !selected || conflict || busy || source === undefined) return;
    setBusy(true); setError("");
    try {
      const from = source && (await write.roster(source.classId)).items.find(row =>
        row.studentId === student.id && row.enrollmentId === source.id && row.status === "ENROLLED");
      if (source && !from) throw new Error("수강 정보가 바뀌었습니다. 프로필을 새로고침해 주세요.");
      const signature = [student.id, from?.enrollmentId, from?.enrollmentVersion, target, today].join(":");
      if (retry.current.signature !== signature) retry.current = { signature, key: crypto.randomUUID() };
      const common = { classId: target, effectiveDate: today, idempotencyKey: retry.current.key };
      await write.change(from ? { ...common, kind: "transfer", sources: [{ enrollmentId: from.enrollmentId, enrollmentVersion: from.enrollmentVersion }] }
        : { ...common, kind: "add", studentIds: [student.id] });
      setSource(undefined);
      setNotice(source ? `수업을 변경했습니다. 새 수업은 ${selected.className}입니다.` : `${selected.className} 수강을 추가했습니다.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "저장하지 못했습니다. 다시 시도해 주세요.");
    } finally { setBusy(false); }
  };
  return <article className="section-panel">
    <div className="section-heading"><h3>현재 수강</h3>
      {write && <button className="ghost-button" type="button" onClick={() => start(null)}>수업 추가</button>}
    </div>
    {notice && <p role="status">{notice}</p>}
    {!current.length && <p>현재 수강 중인 반이 없습니다.</p>}
    {current.map(item => {
      const session = active.find(row => row.classId === item.classId);
      return <div key={item.id} className={styles.row}>
        <div><strong>{session ? <ClassLink session={session}/> : item.className}</strong>
          <div><CourseLink id={item.courseId} name={item.courseName}/> · {session && slotLabel(session) + " · "}
            {item.instructor ? <InstructorLink {...item.instructor}/> : "강사 미배정"}</div>
        </div>
        {write && item.status === "enrolled" && (!teacherId || item.instructor?.id === teacherId) &&
          <button type="button" className="ghost-button" aria-label={item.className + " 수업 변경"} onClick={() => start(item)}>변경</button>}
      </div>;
    })}
    {source !== undefined && <Modal title={student.name + (source ? " 수업 변경" : " 수업 추가")} ariaLabel="수강 신청" dismissible={!busy} onClose={() => setSource(undefined)}>
      <div className={styles.form}>
        {source && <strong>현재 수업 · {source.className}</strong>}
        {options.length ? <label>새 수업<select disabled={busy} value={target} onChange={event => { setTarget(event.target.value); setError(""); }}>
          <option value="">수업 선택</option>
          {options.map(item => <option key={item.classId} value={item.classId}>{item.className} · {slotLabel(item)} · {item.instructor?.name ?? "강사 미배정"}</option>)}
        </select></label> : <p>현재 시간표에 추가할 수 있는 정규 수업이 없습니다.</p>}
        {selected && <div><strong>{selected.className}</strong><p>{selected.courseName} · {slotLabel(selected)} · {selected.instructor?.name ?? "강사 미배정"}</p>
          {source && source.courseId !== selected.courseId && <p>과정도 바뀝니다. {source.courseName} → {selected.courseName}</p>}
          <p>오늘({today})부터 {source ? "기존 수업 대신 새 수업에 참여합니다." : "기존 수업을 유지하고 새 수업에 참여합니다."}</p>
        </div>}
        {conflict && <p role="alert">{conflict.className} 수업과 시간이 겹칩니다. 다른 수업을 선택해 주세요.</p>}
        {error && <p role="alert">{error}</p>}
        <div className={styles.actions}>
          <button type="button" className="ghost-button" disabled={busy} onClick={() => setSource(undefined)}>취소</button>
          <button type="button" className="primary-button button-brand" disabled={busy || !selected || !!conflict} onClick={() => void save()}>{busy ? "저장 중…" : source ? "변경 확정" : "추가 확정"}</button>
        </div>
      </div>
    </Modal>}
  </article>;
}
