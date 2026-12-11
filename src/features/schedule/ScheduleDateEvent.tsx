import { useRef, useState } from "react";
import type { AcademicSemester } from "../../entities/schedule/api/schedule-repository";
import { calendarEntries, entryKey, eventLabels, type CalendarEntry } from "../../entities/schedule/semester-calendar";
import { Modal } from "../../shared/ui/Modal";
import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import styles from "./ScheduleDateEvent.module.css";
import { Pencil } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";

export function DateEventList({ entries, onEdit }: { entries: CalendarEntry[]; onEdit?: (entry: CalendarEntry) => void }) {
  if (!entries.length) return null;
  return <ul className={styles.list} aria-label="날짜별 일정">{entries.map((entry) => <li key={entryKey(entry)}>
    <span className={styles.kind} data-kind={entry.kind}>{eventLabels[entry.kind]}</span>
    <strong>{entry.title}</strong>
    {onEdit && <IconButton label={entry.title + " 일정 수정"} onClick={() => onEdit(entry)}><Pencil aria-hidden="true" size={16} /></IconButton>}
  </li>)}</ul>;
}

export function ScheduleDateEvent({ semester, initialDate, entry, pending, onSave, onClose, onSaved }: {
  semester: AcademicSemester; initialDate: string; entry?: CalendarEntry; pending: boolean;
  onSave: (semester: AcademicSemester) => Promise<unknown>; onClose: () => void; onSaved: (date: string) => void;
}) {
  const [original] = useState(semester);
  const [date, setDate] = useState(initialDate);
  const [kind, setKind] = useState<CalendarEntry["kind"]>(entry?.kind ?? "CONTEST");
  const [title, setTitle] = useState(entry?.kind !== "HOLIDAY" ? entry?.title ?? "" : "");
  const [deleting, setDeleting] = useState(false);
  const dateInput = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const feedback = useActionFeedback();
  const holiday = kind === "HOLIDAY";
  const next: CalendarEntry = holiday ? { date, kind, title: "학기 전체 휴강" } : { date, kind, title: title.trim() };
  const entryId = entry && entryKey(entry);
  const remaining = calendarEntries(original).filter((item) => entryKey(item) !== entryId);
  const duplicate = remaining.some((item) => entryKey(item) === entryKey(next));
  const dirty = entry ? entryKey(next) !== entryId : Boolean(title || date !== initialDate || kind !== "CONTEST");
  const valid = date && next.title && (!holiday || date >= original.startDate) && !duplicate;
  const { confirmDiscard } = useUnsavedChanges(dirty && !pending);
  const close = () => { if (!busy.current) confirmDiscard(onClose); };
  const save = async (remove: boolean) => {
    if (pending || busy.current || (!remove && !valid)) return;
    busy.current = true;
    const updated = remove ? remaining : [...remaining, next];
    try {
      const saved = await feedback.run(() => onSave({ ...original,
        excludedDates: updated.filter((item) => item.kind === "HOLIDAY").map((item) => item.date).sort(),
        calendarEvents: updated.filter((item) => item.kind !== "HOLIDAY"),
      }));
      if (saved) onSaved(remove ? initialDate : date);
    } finally { busy.current = false; }
  };

  return <Modal title={entry ? "날짜 일정 수정" : "날짜 일정 등록"} dismissible={!pending} initialFocusRef={dateInput} onClose={close}>
    <form className={styles.form} onSubmit={(event) => { event.preventDefault(); void save(false); }}>
      <p className={styles.semester}>{original.name}</p>
      <label>날짜<input ref={dateInput} type="date" value={date} min={holiday ? original.startDate : undefined}
        required disabled={pending} onChange={(event) => setDate(event.target.value)} /></label>
      <fieldset disabled={pending}><legend>일정 종류</legend><div className={styles.kinds}>
        {(["CONTEST", "CERTIFICATION", "HOLIDAY"] as const).map((value) => <label key={value}>
          <input type="radio" name="eventKind" value={value} checked={kind === value} onChange={() => setKind(value)} />{eventLabels[value]}
        </label>)}
      </div></fieldset>
      {holiday ? <p className={styles.note}>이 학기의 모든 반에 적용합니다. 이 날짜의 정규 수업과 이어지는 회차가 같은 요일의 다음 수업일로 밀립니다.</p>
        : <label>일정 이름<input maxLength={100} required disabled={pending} placeholder={kind === "CONTEST" ? "예: 교내 코딩 대회" : "예: COS Pro 2급 시험"}
            value={title} onChange={(event) => setTitle(event.target.value)} /></label>}
      {entry?.kind === "HOLIDAY" && (deleting || !holiday || date !== initialDate) && <p className={styles.note}>기존 휴강일을 해제하면 해당 요일의 정규 수업 날짜를 다시 계산합니다.</p>}
      {duplicate && <p role="alert">이 날짜에 같은 일정이 등록되어 있습니다.</p>}
      {feedback.notice}
      {deleting && <p>이 일정을 삭제할까요?</p>}
      <div className={styles.actions}>
        {entry && <button type="button" className="ghost-button" disabled={pending} onClick={() => setDeleting(!deleting)}>{deleting ? "삭제 취소" : "일정 삭제"}</button>}
        {deleting ? <button type="button" className="primary-button" disabled={pending} onClick={() => void save(true)}>삭제 확인</button> :
          <button type="submit" className="primary-button" disabled={pending || !valid || (Boolean(entry) && !dirty)}>
            {pending ? "저장 중…" : holiday ? "학기 휴강 저장" : "일정 저장"}
          </button>}
      </div>
    </form>
  </Modal>;
}
