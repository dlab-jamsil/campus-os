import { getKoreaDateTimeParts } from "../shared/lib/korea-date";
import { createContext, useContext, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Modal } from "../shared/ui/Modal";
import type { CourseDefinition } from "./models";
import type { ScheduleSession } from "./schedule/api/schedule-mapper";
import type { ClassRoster, EnrollmentChange } from "./schedule/api/student-assignment-repository";
import styles from "./StudyLinks.module.css";

type Named = { id: string; name: string };
type Detail = { course: Named } | { session: ScheduleSession };
type Access = {
  students: boolean; instructors: boolean; lessons: boolean; teacherId?: string;
  sessions: ScheduleSession[]; courses: CourseDefinition[];
  write?: { roster: (id: string) => Promise<ClassRoster>; change: (input: EnrollmentChange) => Promise<unknown> };
};
export const StudyContext = createContext<Access & { open?: (detail: Detail) => void }>({
  students: false, instructors: false, lessons: false, sessions: [], courses: [],
});

export function StudentLink({ id, name }: Named) {
  return useContext(StudyContext).students
    ? <Link className={styles.link} to={`/students?student=${encodeURIComponent(id)}&view=profile`}>{name}</Link> : <>{name}</>;
}

export function InstructorLink({ id, name }: Named) {
  return useContext(StudyContext).instructors
    ? <Link className={styles.link} to={`/instructors?instructor=${encodeURIComponent(id)}`}>{name}</Link> : <>{name}</>;
}

export function CourseLink(course: Named) {
  const { open } = useContext(StudyContext);
  return open ? <button type="button" className={styles.link} onClick={() => open({ course })}>{course.name}</button> : <>{course.name}</>;
}

export function SessionLink({ id, children }: { id?: string; children: ReactNode }) {
  const { sessions, open } = useContext(StudyContext);
  const session = sessions.find(item => item.id === id);
  return session && open ? <button type="button" className={styles.link} onClick={() => open({ session })}>{children}</button> : <>{children}</>;
}

export function ClassLink({ session }: { session: ScheduleSession }) {
  const { open } = useContext(StudyContext);
  return <button type="button" className={styles.link} onClick={() => open?.({ session })}>{session.className}</button>;
}

export function regularClasses(sessions: ScheduleSession[]) {
  const today = getKoreaDateTimeParts().date;
  const byClass = new Map<string, ScheduleSession>();
  for (const item of sessions) {
    if (item.type !== "regular" || item.status === "cancelled") continue;
    const previous = byClass.get(item.classId);
    const upcoming = item.status === "scheduled" && item.date >= today;
    const wasUpcoming = previous?.status === "scheduled" && previous.date >= today;
    if (!previous || (upcoming ? !wasUpcoming || item.date < previous.date : !wasUpcoming && item.date > previous.date)) {
      byClass.set(item.classId, item);
    }
  }
  return [...byClass.values()];
}

export function weekday(item: ScheduleSession) {
  const index = ["SUNDAY","MONDAY","TUESDAY","WEDNESDAY","THURSDAY","FRIDAY","SATURDAY"].indexOf(item.classSlot?.dayOfWeek ?? "");
  return index < 0 ? new Date(item.date).getUTCDay() : index;
}

export function slotLabel(item: ScheduleSession) {
  const slot = item.classSlot ?? item;
  return `${"일월화수목금토"[weekday(item)]} ${slot.startsAt.slice(0,5)}–${slot.endsAt.slice(0,5)}`;
}

export function StudyLinks({ children, ...access }: Access & { children: ReactNode }) {
  const [detail, open] = useState<Detail>();
  const session = detail && "session" in detail ? detail.session : undefined;
  const course = detail && "course" in detail ? detail.course : undefined;
  const info = access.courses.find(item => item.id === course?.id);
  const related = regularClasses(access.sessions.filter(item => item.courseId === course?.id));
  return <StudyContext.Provider value={{ ...access, open }}>
    {children}
    {detail && <Modal title={session?.className ?? course?.name ?? ""} ariaLabel={session ? "수업 상세" : "과정 상세"} onClose={() => open(undefined)}>
      <div className={styles.content}>
        {session && <>
          <strong><CourseLink id={session.courseId} name={session.courseName}/></strong>
          <span>{session.date} · {session.startsAt.slice(0,5)}–{session.endsAt.slice(0,5)} · {session.room || "강의실 미정"} · {session.instructor ? <InstructorLink {...session.instructor}/> : "강사 미배정"}</span>
          {access.students && (!access.teacherId || session.instructor?.id === access.teacherId) && <>
            <strong>{session.date} 참여 학생 {session.roster.length}명</strong>
            <div className={styles.names}>{session.roster.map(student => <StudentLink key={student.id} {...student}/>)}</div>
          </>}
        </>}
        {course && <>
          {info && <><span>{[info.category, info.target, info.durationMinutes + "분"].filter(Boolean).join(" · ")}</span>{info.description && <p>{info.description}</p>}</>}
          <strong>연결된 정규 수업</strong>
          {related.length === 0 && <span>현재 시간표에 표시할 수업이 없습니다.</span>}
          {related.map(item => <div key={item.classId}><ClassLink session={item}/> · {slotLabel(item)} · {item.instructor?.name ?? "강사 미배정"}</div>)}
          {access.lessons && <Link className={styles.link} to={`/lessons?view=links&course=${encodeURIComponent(course.id)}`}>과정 교안 보기</Link>}
        </>}
      </div>
    </Modal>}
  </StudyContext.Provider>;
}
