import { IconButton } from "../../shared/ui/IconButton";
import { AssignmentContent, type StudentAssignmentCommands } from "./StudentAssignmentDrawer";
import { CourseLink, InstructorLink } from "../../entities/StudyLinks";
import { ArrowLeft, Pencil, X } from "lucide-react";
import { ScheduleSessionEditor } from "./ScheduleSessionEditor";
import { useEffect, useRef, useState } from "react";
import type { ScheduleSession } from "../../entities/schedule/api/schedule-mapper";
import { useDiscardConfirmation } from "../../shared/ui/useUnsavedChanges";
import { RosterNames } from "./InlineRoster";
import { ScheduleClassClosure } from "./ScheduleClassClosure";
import { ScheduleInlineClass, type BoardEditorCommands, type SlotPreset } from "./ScheduleInlineClass";
import { ClassGoalLink } from "./ClassGoalLink";
import styles from "./ScheduleBoardPanel.module.css";

export function ScheduleBoardPanel({ commands, preset, session: initialSession, sessions, onClose, assignment, assignmentMode, rosterVisible, onChange }: {
  commands?: BoardEditorCommands;
  assignment?: StudentAssignmentCommands;
  assignmentMode: boolean;
  rosterVisible: boolean;
  onChange: () => void;
  preset?: SlotPreset;
  session?: ScheduleSession;
  sessions: ScheduleSession[];
  onClose: () => void;
}) {
  const [selected, setSelected] = useState(initialSession?.id);
  const choices = sessions.filter(item => item.classId === initialSession?.classId).sort((a, b) => a.date.localeCompare(b.date));
  const session = choices.find(item => item.id === selected) ?? initialSession;
  const regular = session?.type === "regular";
  const [editing, setEditing] = useState(!session);
  const [closing, setClosing] = useState(false);
  const [managing, setManaging] = useState(assignmentMode);
  const pending = commands?.pending || closing || Boolean(assignment?.updateEnrollments.isPending);
  const showRoster = managing && assignment && session;
  const roster = session?.roster ?? [];
  const heading = useRef<HTMLHeadingElement>(null);
  const { confirmDiscard } = useDiscardConfirmation();
  useEffect(() => { if (!editing) heading.current?.focus(); }, [editing, managing]);
  const close = () => { if (!pending) confirmDiscard(onClose); };
  return <aside className={styles.panel} aria-label="학기 수업 패널"
    onKeyDown={(event) => { if (event.key === "Escape" && !event.defaultPrevented) { event.stopPropagation(); close(); } }}>
    <header className={styles.header}>
      <div className={styles.title}>
        {showRoster && !assignmentMode && <IconButton label="수업 정보로 돌아가기" type="button" disabled={pending} onClick={() => setManaging(false)}><ArrowLeft size={17} aria-hidden="true" /></IconButton>}
        <h3 ref={heading} tabIndex={-1}>{session?.className ?? "수업 추가"}</h3>
        {commands && regular && !editing && !showRoster && <IconButton type="button" label="수업 이름·단계 변경" disabled={pending}
          onClick={() => confirmDiscard(() => commands.onRename(session.classId))}><Pencil size={16} aria-hidden="true" /></IconButton>}
      </div>
      <IconButton label="닫기" type="button" disabled={pending} onClick={close}><X size={17} aria-hidden="true" /></IconButton>
    </header>
    {showRoster ?
      <AssignmentContent key={session.classId} className={session.className} commands={assignment} initialClassId={session.classId} onChange={onChange} />
    : editing && commands && preset ? <ScheduleInlineClass commands={commands} preset={preset} classId={session?.classId}
      onClose={onClose} onCancel={() => session ? setEditing(false) : onClose()} /> : session && <>
      {commands && initialSession?.type === "regular" ?
        <label className={styles.session}>대상 회차
          <select aria-label="대상 회차" value={session.id} disabled={pending} onChange={event => {
            const id = event.target.value;
            confirmDiscard(() => setSelected(id));
          }}>
            {choices.map(item => <option key={item.id} value={item.id}>{item.date} · {item.typeLabel} · {item.statusLabel}</option>)}
          </select>
        </label> : <p>{session.typeLabel} · {session.date} · {session.statusLabel}</p>}
      <dl className={styles.details}>
        <div><dt>과정</dt><dd><CourseLink id={session.courseId} name={session.courseName} /></dd></div>
        <div><dt>시간</dt><dd>{session.startsAt.slice(0, 5)}–{session.endsAt.slice(0, 5)}</dd></div>
        <div><dt>강의실</dt><dd>{session.room || "미정"}</dd></div>
        <div><dt>강사</dt><dd>{session.instructor ? <InstructorLink {...session.instructor} /> : "미배정"}</dd></div>
      </dl>
      <ClassGoalLink session={session} className={`ghost-button ${styles.goalLink}`} />
      {rosterVisible && <section className={styles.roster}>
        <header><h4>수강생 {roster.length}명</h4>
          {assignment && regular && <button className="ghost-button" type="button" disabled={pending} onClick={() => confirmDiscard(() => setManaging(true))}>학생 관리</button>}
        </header>
        <div>{roster.length ? <RosterNames roster={roster} /> : <p>등록된 수강생이 없습니다.</p>}</div>
      </section>}
      {commands && regular && preset && <button className="ghost-button" type="button" disabled={pending} onClick={() => confirmDiscard(() => setEditing(true))}><Pencil aria-hidden="true" size={18} />학기 수업 편집</button>}
    </>}
    {commands && !showRoster && session && !editing && <ScheduleSessionEditor commands={commands} session={session} sessions={sessions} />}
    {commands && !showRoster && regular && !editing && commands.closure && <ScheduleClassClosure classId={session.classId} commands={commands.closure}
      disabled={pending} onBusyChange={setClosing} onClosed={onClose} />}
  </aside>;
}
