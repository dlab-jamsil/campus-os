import { Pencil } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { ClassLink, InstructorLink } from "../../entities/StudyLinks";
import { useRef, useState } from "react";
import type { ScheduleSession } from "../../entities/schedule/api/schedule-mapper";
import type { UpdateTodaySessionInput } from "../../entities/schedule/api/schedule-repository";
import { formatKoreaShortDate, getKoreaDateTimeParts } from "../../shared/lib/korea-date";
import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import { useDiscardConfirmation, useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { InlineRoster, RosterNames } from "./InlineRoster";
import { DateEventList } from "./ScheduleDateEvent";
import type { CalendarEntry } from "../../entities/schedule/semester-calendar";
import type { StudentAssignmentCommands } from "./StudentAssignmentDrawer";
import styles from "./ScheduleToday.module.css";

type SaveSession = (input: UpdateTodaySessionInput) => Promise<unknown>;
type Field = "startsAt" | "endsAt" | "room";
const fields: Array<[Field, string]> = [["startsAt", "시작"], ["endsAt", "종료"], ["room", "강의실"]];
const values = (session: ScheduleSession) => ({
  startsAt: session.startsAt.slice(0, 5), endsAt: session.endsAt.slice(0, 5), room: session.room,
});

function TodayRowEditor({ session, field, onClose, onSave, pending, onReload }: {
  session: ScheduleSession; field: Field; pending: boolean; onClose: () => void; onSave: SaveSession; onReload: () => void;
}) {
  const [draft, setDraft] = useState(() => values(session));
  const original = values(session);
  const dirty = fields.some(([key]) => draft[key] !== original[key]);
  const feedback = useActionFeedback();
  const { confirmDiscard } = useUnsavedChanges(dirty);
  const validTime = Boolean(draft.startsAt && draft.endsAt && draft.endsAt > draft.startsAt);
  const save = () => {
    const { version, classSlot } = session;
    if (!dirty || !validTime || pending || version === undefined || !classSlot) return;
    const room = draft.room.trim();
    void feedback.run(() => onSave({
      classId: session.classId, sessionId: session.id, date: session.date,
      version, classVersion: classSlot.version,
      startsAt: draft.startsAt, endsAt: draft.endsAt,
      roomOverride: !room || room === classSlot.room ? null : room,
    }).then(onClose));
  };
  return <form className={styles.row} aria-label={session.className + " 오늘 회차 편집"}
    onSubmit={(event) => { event.preventDefault(); save(); }}
    onKeyDown={(event) => { if (event.key === "Escape" && !pending) onClose(); }}>
    <div className={styles.identity}><strong><ClassLink session={session}/></strong><span>{session.instructor ? <InstructorLink {...session.instructor}/> : "강사 미배정"}</span></div>
    {fields.map(([key, label]) => <label key={key}><span>{label}</span><input autoFocus={field === key}
      disabled={pending} type={key === "room" ? "text" : "time"} required={key !== "room"}
      aria-invalid={key === "endsAt" && !validTime || undefined}
      maxLength={key === "room" ? 80 : undefined} placeholder={key === "room" ? session.classSlot?.room || "미정" : undefined}
      value={draft[key]} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} /></label>)}
    <div className={styles.actions}><button className="ghost-button" disabled={pending} type="button" onClick={onClose}>취소</button>
      <button className="primary-button" disabled={!validTime || !dirty || pending} type="submit">{pending ? "저장 중" : "오늘만 저장"}</button></div>
    {!validTime && <p className={styles.message}>종료 시각을 시작 시각보다 늦게 입력해 주세요.</p>}
    {feedback.notice && <div className={styles.message}>{feedback.notice}<button type="button" className="ghost-button" onClick={() => confirmDiscard(() => { onClose(); onReload(); })}>최신 시간표 불러오기</button></div>}
  </form>;
}

export function ScheduleToday({ onRename, sessions, onSave, pending, onReload, assignment, rosterVisible, instructorId, events, onEditEvent }: {
  onRename?: (classId: string) => void;
  events: CalendarEntry[]; onEditEvent?: (entry: CalendarEntry) => void;
  assignment?: StudentAssignmentCommands; rosterVisible: boolean; instructorId?: string;
  sessions: ScheduleSession[]; onSave?: SaveSession; pending: boolean; onReload: () => void;
}) {
  const today = getKoreaDateTimeParts().date;
  const items = sessions.filter((item) => item.date === today);
  const [active, setActive] = useState<{ session: ScheduleSession; field: Field } | null>(null);
  const { confirmDiscard } = useDiscardConfirmation();
  const [rosterId, setRosterId] = useState<string | null>(null);
  const panel = useRef<HTMLElement>(null);
  const close = () => {
    setActive(null);
    if (active) requestAnimationFrame(() => {
      panel.current?.querySelector<HTMLButtonElement>(`[data-field="${active.session.id}-${active.field}"]`)?.focus({ preventScroll: true });
    });
  };
  return <article ref={panel} className={styles.panel} aria-label="오늘 회차 시간표">
    <header><h2>{new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric", weekday: "long", timeZone: "Asia/Seoul" }).format(new Date())}</h2>
      <span>{items.length}개 수업</span></header>
    {events.length > 0 && <div className={styles.events}><DateEventList entries={events} onEdit={onEditEvent} /></div>}
    {items.length === 0 ? <p className={styles.empty}>선택한 학기에 오늘 예정된 수업이 없습니다.</p> : <>
      <div className={styles.columns} aria-hidden="true"><span>수업 / 강사</span><span>시작</span><span>종료</span><span>강의실</span><span>회차</span></div>
      {items.map((session) => {
        if (active?.session.id === session.id && onSave) return <TodayRowEditor key={session.id} session={active.session}
          field={active.field} pending={pending} onClose={close} onSave={onSave} onReload={onReload} />;
        const editable = onSave && session.type === "regular" && session.status === "scheduled" && session.version !== undefined && session.classSlot;
        const current = values(session);
        return <div className={styles.row} key={session.id} role="group" aria-label={session.className + " 수업"}>
          <div className={styles.identity}><div className={styles.title}><strong><ClassLink session={session}/></strong>
            {onRename && session.type === "regular" && <IconButton type="button" label="수업 이름·단계 변경" disabled={pending}
              onClick={() => confirmDiscard(() => { setActive(null); setRosterId(null); onRename(session.classId); })}><Pencil size={16} aria-hidden="true" /></IconButton>}
          </div><span>{session.instructor ? <InstructorLink {...session.instructor}/> : "강사 미배정"}</span></div>
          {fields.map(([key, label]) => <div className={styles.cell} key={key}><small>{label}</small>{editable
            ? <button data-field={session.id + "-" + key} disabled={pending} aria-label={session.className + " " + label + " 수정"} onClick={() => confirmDiscard(() => { setRosterId(null); setActive({ session, field: key }); })} type="button">{current[key] || "미정"}</button>
            : <span>{current[key] || "미정"}</span>}</div>)}
          <span className={styles.status}>{session.typeLabel} · {session.statusLabel}</span>
          {rosterVisible && <div className={styles.roster}>
            {assignment && session.type === "regular" && session.status === "scheduled" && (!instructorId || session.instructor?.id === instructorId)
              ? <InlineRoster slot={`${formatKoreaShortDate(session.date)} ${session.startsAt.slice(0, 5)}`} classId={session.classId} className={session.className} sessionId={session.id}
                  open={rosterId === session.id} onOpen={() => confirmDiscard(() => { setActive(null); setRosterId(session.id); })}
                  onClose={() => setRosterId(null)} roster={session.roster} commands={assignment} />
              : session.roster.length ? <RosterNames roster={session.roster} /> : <span>배정된 학생 없음</span>}
          </div>}
        </div>;
      })}
    </>}
  </article>;
}
