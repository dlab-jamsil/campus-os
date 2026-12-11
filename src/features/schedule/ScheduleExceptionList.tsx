import { useState } from "react";
import type { ScheduleSession } from "../../entities/schedule/api/schedule-mapper";
import { scheduleSessionRoom } from "../../entities/schedule/schedule-board-model";
import { weekScheduleExceptions } from "../../entities/schedule/schedule-exceptions";
import styles from "./ScheduleExceptionList.module.css";

const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
const dateLabel = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}(${weekdays[new Date(`${date}T00:00:00Z`).getUTCDay()]})`;
const kindLabel = { makeup: "보강", cancelled: "휴강" } as const;

/** 선택한 주의 보강·휴강 회차 목록. 실제 시간표 응답(MAKEUP 회차·CANCELLED 상태)만 보여 준다. */
export function ScheduleExceptionList({ onSelect, rosterVisible, sessions, today }: {
  onSelect: (session: ScheduleSession) => void;
  rosterVisible: boolean;
  sessions: ScheduleSession[];
  today: string;
}) {
  const [date, setDate] = useState(today);
  const { week, items } = weekScheduleExceptions(sessions, date);
  return <section className={styles.list} aria-labelledby="schedule-exceptions-title">
    <header className={styles.header}>
      <h3 id="schedule-exceptions-title">{date === today ? "이번 주 보강·휴강" : "선택한 주 보강·휴강"}</h3>
      <span>{dateLabel(week.from)}–{dateLabel(week.to)} · {items.length}건</span>
    </header>
    <label className={styles.week}>조회할 주의 날짜<input aria-label="보강·휴강 조회 날짜" type="date" value={date} onChange={(event) => { if (event.target.value) setDate(event.target.value); }} /></label>
    {items.length === 0
      ? <p className={styles.empty}>선택한 주의 보강·휴강 수업이 없습니다.</p>
      : <ul>{items.map(({ kind, session }) => {
        const room = scheduleSessionRoom(session) || "강의실 미정";
        const students = session.roster.length;
        const label = kind === "cancelled" && session.type === "makeup" ? "보강 취소" : kindLabel[kind];
        return <li key={session.id}>
          <button type="button" className={styles.item} data-kind={kind} onClick={() => onSelect(session)}
            aria-label={`${dateLabel(session.date)} ${session.startsAt.slice(0, 5)} ${session.className} ${label}`}>
            <span className={styles.when}><b>{dateLabel(session.date)}</b>{session.startsAt.slice(0, 5)}–{session.endsAt.slice(0, 5)}</span>
            <span className={styles.what}><strong>{session.className}</strong><small>{session.courseName} · {session.instructor?.name ?? "강사 미배정"} · {room}{rosterVisible ? ` · 학생 ${students}명` : ""}</small></span>
            <span className={styles.kind} data-kind={kind}>{label}</span>
          </button>
        </li>;
      })}</ul>}
  </section>;
}
