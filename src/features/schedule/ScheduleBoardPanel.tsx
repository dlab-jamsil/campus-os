import { Pencil } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { ScheduleSessionEditor } from "./ScheduleSessionEditor";
import { useEffect, useRef, useState } from "react";
import type { ScheduleSession } from "../../entities/schedule/api/schedule-mapper";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { RosterNames } from "./InlineRoster";
import { ScheduleClassClosure } from "./ScheduleClassClosure";
import { ScheduleInlineClass, type BoardEditorCommands, type SlotPreset } from "./ScheduleInlineClass";
import styles from "./ScheduleBoardPanel.module.css";

export function ScheduleBoardPanel({ commands, preset, session, sessions, onClose }: {
  commands: BoardEditorCommands;
  preset: SlotPreset;
  session?: ScheduleSession;
  sessions: ScheduleSession[];
  onClose: () => void;
}) {
  const [editing, setEditing] = useState(!session);
  const [closing, setClosing] = useState(false);
  const pending = commands.pending || closing;
  const heading = useRef<HTMLHeadingElement>(null);
  const { confirmDiscard } = useUnsavedChanges(false);
  useEffect(() => { if (!editing) heading.current?.focus(); }, [editing]);
  const close = () => { if (!pending) confirmDiscard(onClose); };
  return <aside className={styles.panel} aria-label="학기 수업 패널"
    onKeyDown={(event) => { if (event.key === "Escape" && !event.defaultPrevented) { event.stopPropagation(); close(); } }}>
    <header className={styles.header}>
      <div><span>학기 정규 수업</span><h3 ref={heading} tabIndex={-1}>{session?.className ?? "수업 추가"}</h3></div>
      <button className="ghost-button" type="button" disabled={pending} onClick={close}>닫기</button>
    </header>
    {editing ? <ScheduleInlineClass commands={commands} preset={preset} classId={session?.classId}
      onClose={onClose} onCancel={() => session ? setEditing(false) : onClose()} /> : session && <>
      <dl className={styles.details}>
        <div><dt>과정</dt><dd>{session.courseName}</dd></div>
        <div><dt>시간</dt><dd>{preset.startTime}–{(session.classSlot?.endsAt ?? session.endsAt).slice(0, 5)}</dd></div>
        <div><dt>강의실</dt><dd>{session.classSlot?.room || "미정"}</dd></div>
        <div><dt>강사</dt><dd>{session.instructor?.name ?? "미배정"}</dd></div>
      </dl>
      <section className={styles.roster}><h4>수강생</h4><div>{session.roster.filter((student) => !student.sessionOnly).length
        ? <RosterNames roster={session.roster.filter((student) => !student.sessionOnly)} />
        : <p>등록된 수강생이 없습니다.</p>}</div></section>
      <p className={styles.help}>반 이름·과정·강사 등 기본 정보를 편집할 수 있습니다.</p>
      <IconButton tone="primary" label="학기 수업 편집" type="button" disabled={pending} onClick={() => confirmDiscard(() => setEditing(true))}><Pencil aria-hidden="true" size={18} /></IconButton>
    </>}
    {session && !editing && <ScheduleSessionEditor commands={commands} session={session} sessions={sessions} />}
    {session && session.type === "regular" && commands.closure && <ScheduleClassClosure classId={session.classId} commands={commands.closure}
      disabled={pending} onBusyChange={setClosing} onClosed={onClose} />}
  </aside>;
}
