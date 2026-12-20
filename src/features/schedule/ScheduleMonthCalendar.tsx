import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { entryKey, eventLabels, type CalendarEntry } from "../../entities/schedule/semester-calendar";
import { DateEventList } from "./ScheduleDateEvent";
import type { ScheduleScope } from "../../entities/schedule/api/schedule-repository";
import type { ScheduleSession } from "../../entities/schedule/api/schedule-mapper";
import { ScheduleSessionDetail } from "./ScheduleSessionDetail";
import styles from "./ScheduleMonthCalendar.module.css";

const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
const toDateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const parseDate = (value: string) => new Date(`${value}T00:00:00`);

export function ScheduleMonthCalendar({ mode, onRename, onAssignClass, onEditSession, scope, sessions, entries, selectedDate, onSelectDate, onEditEvent }: {
  entries: CalendarEntry[];
  selectedDate: string;
  onSelectDate: (date: string) => void;
  onEditEvent?: (date: string, entry?: CalendarEntry) => void;
  mode: "admin" | "teacher";
  onAssignClass?: (classId: string) => void;
  onRename?: (classId: string) => void;
  onEditSession?: (session: ScheduleSession) => void;
  scope: ScheduleScope;
  sessions: ScheduleSession[];
}) {
  const firstSessionDate = sessions[0]?.date;
  const visibleMonth = useMemo(() => parseDate(selectedDate), [selectedDate]);
  const [selectedSession, setSelectedSession] = useState<ScheduleSession | null>(null);
  const rosterVisible = mode !== "teacher" || scope === "mine";

  const entriesByDate = useMemo(() => {
    const grouped = new Map<string, CalendarEntry[]>();
    entries.forEach((entry) => grouped.set(entry.date, [...(grouped.get(entry.date) ?? []), entry]));
    return grouped;
  }, [entries]);

  const sessionsByDate = useMemo(() => {
    const grouped = new Map<string, ScheduleSession[]>();
    sessions.forEach((session) => grouped.set(session.date, [...(grouped.get(session.date) ?? []), session]));
    grouped.forEach((items) => items.sort((a, b) => a.startsAt.localeCompare(b.startsAt)));
    return grouped;
  }, [sessions]);
  const days = useMemo(() => {
    const start = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1);
    start.setDate(start.getDate() - start.getDay());
    return Array.from({ length: 42 }, (_, index) => {
      const date = new Date(start);
      date.setDate(start.getDate() + index);
      return date;
    });
  }, [visibleMonth]);
  const selectedItems = sessionsByDate.get(selectedDate) ?? [];
  const moveMonth = (offset: number) => onSelectDate(toDateKey(new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + offset, 1)));

  return <article className={styles.panel} aria-label="월간 시간표">
    <header className={styles.toolbar}>
      <div>
        <strong>{visibleMonth.getFullYear()}년 {visibleMonth.getMonth() + 1}월</strong>
      </div>
      <div className={styles.monthControls}>
        <button aria-label="이전 달" onClick={() => moveMonth(-1)} type="button"><ChevronLeft size={17} /></button>
        <button onClick={() => onSelectDate(firstSessionDate ?? toDateKey(new Date()))} type="button">수업 있는 달</button>
        <button aria-label="다음 달" onClick={() => moveMonth(1)} type="button"><ChevronRight size={17} /></button>
      </div>
    </header>
    <div className={styles.legend} aria-label="일정 구분"><span><i className={styles.regular} />정규 수업</span><span><i className={styles.makeup} />보강</span><span><i className={styles.cancelled} />휴강</span></div>
    <div className={styles.weekdays}>{weekdays.map((weekday) => <span key={weekday}>{weekday}</span>)}</div>
    <div className={styles.calendar}>
      {days.map((date) => {
        const dateKey = toDateKey(date);
        const items = sessionsByDate.get(dateKey) ?? [];
        const dayEntries = entriesByDate.get(dateKey) ?? [];
        const outside = date.getMonth() !== visibleMonth.getMonth();
        return <div aria-current={selectedDate === dateKey ? "date" : undefined} className={`${styles.day} ${outside ? styles.outside : ""}`} key={dateKey}>
          <div className={styles.dayHeader}><button aria-label={`${dateKey} 수업 ${items.length}개${dayEntries.length ? ` 일정 ${dayEntries.length}개` : ""}`} aria-pressed={selectedDate === dateKey} className={styles.daySelect} onClick={() => onSelectDate(dateKey)} type="button"><span className={styles.dayNumber}>{date.getDate()}</span></button>
            {onEditEvent && <button className={styles.addEvent} type="button" title="이 날짜에 일정 등록" aria-label={dateKey + " 일정 등록"} onClick={() => onEditEvent(dateKey)}><Plus size={14} aria-hidden="true" /></button>}
          </div>
          <div className={styles.daySessions}>
            {dayEntries.map((entry) => <button type="button" key={entryKey(entry)} className={styles.event} data-kind={entry.kind}
              aria-label={dateKey + " " + entry.title + " 일정"} onClick={() => { onSelectDate(dateKey); if (onEditEvent) onEditEvent(dateKey, entry); else document.getElementById("calendar-day-agenda")?.scrollIntoView({block: "nearest"}); }}>
              <b>{eventLabels[entry.kind]}</b>{entry.kind !== "HOLIDAY" && <span>{entry.title}</span>}
            </button>)}
            {items.map((session) => <button aria-label={`${session.startsAt.slice(0, 5)} ${session.className} ${session.typeLabel} ${session.statusLabel}`} className={`${styles.session} ${session.status === "cancelled" ? styles.cancelledSession : session.type === "makeup" ? styles.makeupSession : ""}`} key={session.id} onClick={() => { onSelectDate(dateKey); setSelectedSession(session); }} type="button"><b>{session.startsAt.slice(0, 5)}</b><span>{session.className}</span><small>{session.status === "cancelled" ? "휴강" : session.type === "makeup" ? "보강" : session.room || "강의실 미정"}</small></button>)}</div>
        </div>;
      })}
    </div>
    <section id="calendar-day-agenda" className={styles.dayAgenda} aria-label={`${selectedDate} 일정`}>
      <div><strong>{selectedDate} 일정</strong><span>{selectedItems.length}개 회차</span></div>
      <DateEventList entries={entriesByDate.get(selectedDate) ?? []} onEdit={onEditEvent ? (entry) => onEditEvent(selectedDate, entry) : undefined} />
      {selectedItems.length === 0 ? <p>등록된 수업이 없습니다.</p> : <ul className={styles.sessionList}>{selectedItems.map((session) => <li key={session.id}><button onClick={() => setSelectedSession(session)} type="button"><span><b>{session.startsAt.slice(0, 5)}–{session.endsAt.slice(0, 5)}</b><strong>{session.className}</strong></span><span>{session.typeLabel} · {session.statusLabel} · {session.instructor?.name ?? "강사 미배정"}</span></button></li>)}</ul>}
    </section>
    {selectedSession && <ScheduleSessionDetail onRename={onRename} canAssign={mode === "admin" && Boolean(onAssignClass)} canEdit={mode === "admin" && Boolean(onEditSession) && selectedSession.type === "regular"} onAssign={() => { const target = selectedSession; setSelectedSession(null); onAssignClass?.(target.classId); }} onClose={() => setSelectedSession(null)} onEdit={() => { const target = selectedSession; setSelectedSession(null); onEditSession?.(target); }} rosterVisible={rosterVisible} session={sessions.find(item => item.id === selectedSession.id) ?? selectedSession} />}
  </article>;
}
