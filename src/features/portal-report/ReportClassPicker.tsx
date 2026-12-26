import { Check, ChevronDown } from "lucide-react";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import type { FeedbackTarget } from "../../entities/feedback/api/feedback-mapper";
import type { ReportNoticeRow } from "../../entities/portal-report/notice-models";
import type { ScheduleClass } from "../../entities/schedule/api/schedule-repository";
import { Modal } from "../../shared/ui/Modal";
import { SearchField } from "../../shared/ui/SearchField";
import styles from "./ReportClassPicker.module.css";

export type ClassInfo = { schedule: ScheduleClass[]; targets: FeedbackTarget[] };
type Option = { id: string; name: string; course: string; students: Map<string, string>; enrollments: string[] };
const days = { MONDAY: "월", TUESDAY: "화", WEDNESDAY: "수", THURSDAY: "목", FRIDAY: "금", SATURDAY: "토", SUNDAY: "일" };

export function reportClasses(rows: ReportNoticeRow[]) {
  const options = new Map<string, Option>();
  for (const row of rows) {
    const item: Option = options.get(row.classId) ?? {
      id: row.classId, name: row.className, course: row.courseName, students: new Map<string, string>(), enrollments: [],
    };
    item.students.set(row.studentId, row.studentName);
    item.enrollments.push(row.enrollmentId);
    options.set(row.classId, item);
  }
  return [...options.values()];
}

function describe(classes: Option[], info: ClassInfo) {
  const schedule = new Map(info.schedule.map(item => [item.id, item]));
  const teachers = new Map(info.targets.map(target => [target.enrollmentId, target.instructor]));
  const names = new Map(info.targets.map(target => [target.instructor?.id, target.instructor?.name]));
  return classes.map(item => {
    const lesson = schedule.get(item.id);
    const teacher = lesson ? lesson.instructorId && names.get(lesson.instructorId)
      : item.enrollments.map(id => teachers.get(id)?.name).find(Boolean);
    const start = lesson?.startTime.slice(0, 5);
    const time = lesson && start && days[lesson.dayOfWeek] + "요일" + (item.name.includes(start) ? "" : " " + start);
    const detail = [time, teacher && teacher + " 선생님"].filter(Boolean).join("  ");
    return { ...item, detail };
  });
}

type Props = {
  info: ClassInfo; classes: Option[]; value: string; label: string; disabled?: boolean;
  onChange: (value: string) => void;
};

export function ReportClassPicker({ info, classes, value, label, disabled, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const summaryId = useId();
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const options = describe(classes, info);
  const selected = options.find(item => item.id === value);
  const needle = query.trim().toLowerCase();
  const matches = (text: string) => text.toLowerCase().includes(needle);
  const close = () => { setOpen(false); setQuery(""); };
  const choose = (id: string) => { onChange(id); close(); };

  function navigate(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing) return;
    const buttons = Array.from(results.current?.querySelectorAll("button") ?? []);
    if (event.target === input.current && event.key === "Enter" && needle) {
      event.preventDefault();
      buttons[0]?.click();
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const index = buttons.findIndex(button => event.target === button);
    if (event.key === "ArrowDown") buttons[index + 1]?.focus();
    else if (index > 0) buttons[index - 1].focus();
    else input.current?.focus();
  }

  return <div className={styles.field}>
    반
    <button type="button" className={styles.trigger} aria-label={label} aria-describedby={summaryId} aria-haspopup="dialog" aria-expanded={open}
      disabled={disabled || classes.length <= 1} onClick={() => setOpen(true)}>
      <span id={summaryId}>{selected?.name ?? "전체 반"}{selected?.detail && <small>{selected.detail}</small>}</span>
      <ChevronDown size={16} aria-hidden="true" />
    </button>
    {open && <Modal title="반 선택" initialFocusRef={input} className={styles.dialog} onClose={close}
      placement={window.matchMedia("(max-width: 600px)").matches ? "bottom" : "center"}>
      <div onKeyDown={navigate} className={styles.body}>
        <SearchField inputRef={input} label="반 검색" placeholder="수업명, 선생님 또는 학생 이름" value={query} onChange={text => {
          setQuery(text);
          if (results.current) results.current.scrollTop = 0;
        }} />
        <div ref={results} className={styles.list}>
          {!needle && <button type="button" aria-pressed={value === "all"} onClick={() => choose("all")}>
            전체 반{value === "all" && <Check size={18} aria-hidden="true" />}
          </button>}
          {options.map(item => {
            const students = [...item.students.values()];
            const hits = students.filter(matches);
            if (!hits.length && ![item.name, item.course, item.detail].some(matches)) return null;
            const preview = [...hits, ...students.filter(name => !matches(name))].slice(0, 3);
            return <button type="button" key={item.id} aria-pressed={value === item.id} onClick={() => choose(item.id)}>
              <span><strong>{item.name}</strong>{item.detail && <span>{item.detail}</span>}
                <small>{preview.join(", ")}{students.length > 3 && " 외 " + (students.length - 3) + "명"}</small>
              </span>
              {value === item.id && <Check size={18} aria-hidden="true" />}
            </button>;
          })}
          <p role="status" className={styles.empty}>검색한 반이 없습니다.</p>
        </div>
      </div>
    </Modal>}
  </div>;
}
