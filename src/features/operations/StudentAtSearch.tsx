import { useEffect, useId, useRef, useState } from "react";
import type { OperationStudentCandidate } from "../../entities/operation/api/operation-log-repository";
import styles from "./StudentAtSearch.module.css";

type Props = {
  disabled?: boolean;
  isLoading?: boolean;
  onChange: (studentId: string) => void;
  onSearch: (query: string) => void;
  students: OperationStudentCandidate[];
  value: string;
};

export function StudentAtSearch({ disabled = false, isLoading = false, onChange, onSearch, students, value }: Props) {
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [selectedChoice, setSelectedChoice] = useState<OperationStudentCandidate | null>(null);
  const selected = students.find((student) => student.id === value) ?? (selectedChoice?.id === value ? selectedChoice : null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const matches = students.slice(0, 12);

  useEffect(() => setActiveIndex(0), [query]);
  useEffect(() => { if (!value) setSelectedChoice(null); }, [value]);
  useEffect(() => {
    const close = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const choose = (student: OperationStudentCandidate) => {
    setSelectedChoice(student);
    onChange(student.id);
    setQuery("");
    setOpen(false);
  };

  return <div className={styles.root} ref={rootRef}>
    {selected ? <div className={styles.selected}>
      <span>@{selected.name} · {selected.grade}</span>
      <button aria-label={`${selected.name} 관련 학생 해제`} disabled={disabled} onClick={() => onChange("")} type="button">×</button>
    </div> : <input
      aria-autocomplete="list"
      aria-controls={open ? listboxId : undefined}
      aria-expanded={open}
      aria-label="관련 학생 @검색"
      autoComplete="off"
      disabled={disabled}
      onChange={(event) => { const next = event.target.value; setQuery(next); onSearch(next.replace(/^@/, "")); setOpen(true); }}
      onFocus={() => { onSearch(query.replace(/^@/, "")); setOpen(true); }}
      onKeyDown={(event) => {
        if (event.key === "ArrowDown") { event.preventDefault(); setOpen(true); setActiveIndex((index) => Math.min(index + 1, matches.length - 1)); }
        if (event.key === "ArrowUp") { event.preventDefault(); setActiveIndex((index) => Math.max(index - 1, 0)); }
        if (event.key === "Enter" && open && matches[activeIndex]) { event.preventDefault(); choose(matches[activeIndex]); }
        if (event.key === "Escape") setOpen(false);
      }}
      placeholder="@ 학생 이름·학년 검색"
      role="combobox"
      value={query}
    />}
    {open && !selected && <div className={styles.results} id={listboxId} role="listbox">
      {isLoading ? <span>학생을 검색하는 중입니다.</span> : matches.length === 0 ? <span>일치하는 학생이 없습니다.</span> : matches.map((student, index) => <button
        aria-selected={index === activeIndex}
        className={index === activeIndex ? styles.active : ""}
        key={student.id}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => choose(student)}
        role="option"
        type="button"
      >
        <strong>{student.name}</strong><span>{student.grade}</span>
      </button>)}
    </div>}
  </div>;
}
