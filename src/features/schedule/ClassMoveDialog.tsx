import { useState } from "react";
import type { ScheduleSession } from "../../entities/schedule/api/schedule-mapper";
import { Modal } from "../../shared/ui/Modal";
import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import type { BoardEditorCommands, SlotPreset } from "./ScheduleInlineClass";

const days = { MONDAY: "월", TUESDAY: "화", WEDNESDAY: "수", THURSDAY: "목", FRIDAY: "금", SATURDAY: "토", SUNDAY: "일" };
const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export type ClassMove = { source: ScheduleSession; target: SlotPreset };

export function ClassMoveDialog({ move, sessions, editor, minimumDate, onClose }: {
  move: ClassMove; sessions: ScheduleSession[]; editor: BoardEditorCommands; minimumDate: string; onClose: () => void;
}) {
  const { source, target } = move;
  const [date, setDate] = useState(minimumDate);
  const feedback = useActionFeedback();
  const slot = source.classSlot;
  if (!slot) return null;
  const start = minutes(target.startTime);
  const end = start + minutes(slot.endsAt) - minutes(slot.startsAt);
  const conflicts = new Set(sessions.filter(item => {
    const other = item.classSlot;
    if (item.classId === source.classId || !other || item.type !== "regular" || item.status !== "scheduled" || item.date < date) return false;
    if (other.dayOfWeek !== target.dayOfWeek || minutes(other.endsAt) <= start || minutes(other.startsAt) >= end) return false;
    return (target.room && target.room === other.room) || (source.instructor && item.instructor?.id === source.instructor.id)
      || item.roster.some(student => source.roster.some(enrolled => enrolled.id === student.id));
  }).map(item => item.className));
  const save = () => {
    if (editor.pending || !date || date < minimumDate || end >= 1440) return;
    void feedback.run(async () => {
      await editor.changeException({ kind: "remaining", classId: source.classId, effectiveFrom: date,
        dayOfWeek: target.dayOfWeek, startTime: target.startTime, room: target.room || null, version: slot.version });
      onClose();
    });
  };
  return <Modal title="정규 수업 이동" onClose={onClose} dismissible={!editor.pending}>
    <strong>{source.className}</strong>
    <p>{days[slot.dayOfWeek]}요일 {slot.startsAt.slice(0, 5)} · {slot.room || "미정"} → {days[target.dayOfWeek]}요일 {target.startTime} · {target.room || "미정"}</p>
    <label>적용 시작일 <input type="date" min={minimumDate} required disabled={editor.pending} value={date} onChange={event => setDate(event.target.value)} /></label>
    <p>이날부터 학기 끝까지 남은 정규 회차를 옮깁니다. 이전 회차는 유지하고 이후 개별 변경은 새 일정으로 바꿉니다.</p>
    {conflicts.size > 0 && <p role="alert">시간표에서 강사·강의실 또는 수강생 일정이 겹칠 수 있습니다. {Array.from(conflicts).join(", ")}</p>}
    {end >= 1440 && <p role="alert">자정을 넘기는 수업은 이동할 수 없습니다.</p>}
    {feedback.notice}
    <button type="button" className="ghost-button" onClick={onClose} disabled={editor.pending}>취소</button>
    <button type="button" className="primary-button" onClick={save} disabled={editor.pending || !date || date < minimumDate || end >= 1440}>남은 회차 이동</button>
  </Modal>;
}
