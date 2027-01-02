import type { StudentLabeler } from "../../entities/student/student-label";
import { memo, useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Check } from "lucide-react";
import {
  hasTargetConditions, matchTargetStudents, selectedTargetIds, setMatchAll, targetConditionOptions, toggleTargetStudent,
  type MessageTargetConditions, type MessageTargetOption, type MessageTargetStudent, type TargetSelection,
} from "../../entities/messages/message-target-filter";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { FilterChip } from "../../shared/ui/FilterChip";
import styles from "./MessageTargetPicker.module.css";

type ConditionKey = keyof MessageTargetConditions;

function ConditionGroup({ legend, options, selected, onToggle, disabled }: { legend: string; options: MessageTargetOption[]; selected: string[]; onToggle: (id: string) => void; disabled: boolean }) {
  if (options.length === 0) return null;
  return <fieldset className={styles.conditionGroup} disabled={disabled}>
    <legend>{legend}{selected.length > 0 && <span> {selected.length}개</span>}</legend>
    <div className={styles.chips}>{options.map(option => {
      const pressed = selected.includes(option.id);
      return <FilterChip key={option.id} onClick={() => onToggle(option.id)} pressed={pressed}>{pressed && <Check aria-hidden="true" size={14} />}{option.label}</FilterChip>;
    })}</div>
  </fieldset>;
}

const StudentRow = memo(function StudentRow({ label, student, checked, onToggle, disabled }: { label: ReturnType<StudentLabeler>; student: MessageTargetStudent; checked: boolean; onToggle: (id: string) => void; disabled: boolean }) {
  return <li><label>
    <input checked={checked} disabled={disabled} onChange={() => onToggle(student.id)} type="checkbox" />
    <span className={styles.name}>{student.name}{label.distinct && <small>{label.detail}</small>}</span>
    <span className={styles.meta}>{!label.distinct && student.grade + " · "}{student.primaryGuardian ?? "대표 보호자 미등록"}</span>
  </label></li>;
});

export function MessageTargetPicker({ studentLabel, students, isLoading, error, onRetry, disabled, conditions, onConditionsChange, selection, onSelectionChange }: {
  studentLabel: StudentLabeler; students: MessageTargetStudent[]; isLoading: boolean; error: Error | null; onRetry: () => void; disabled: boolean;
  conditions: MessageTargetConditions; onConditionsChange: (next: MessageTargetConditions) => void;
  selection: TargetSelection; onSelectionChange: (next: TargetSelection) => void;
}) {
  const [search, setSearch] = useState("");
  const [selectedOnly, setSelectedOnly] = useState(false);
  const deferredSearch = useDeferredValue(search.trim().toLowerCase());
  const options = useMemo(() => targetConditionOptions(students), [students]);
  const matched = useMemo(() => matchTargetStudents(students, conditions), [students, conditions]);
  const selectedIds = useMemo(() => new Set(selectedTargetIds(matched, conditions, selection)), [matched, conditions, selection]);
  const visible = useMemo(() => selectedOnly ? matched.filter(student => selectedIds.has(student.id)) : deferredSearch ? matched.filter(student => student.name.toLowerCase().includes(deferredSearch)) : matched, [matched, deferredSearch, selectedIds, selectedOnly]);
  const withConditions = hasTargetConditions(conditions);
  const allMode = selection.matchAll && withConditions;
  const excludedCount = allMode ? matched.length - selectedIds.size : 0;
  const reviewButton = useRef<HTMLButtonElement>(null);
  const selectAll = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (selectAll.current) selectAll.current.indeterminate = withConditions && selectedIds.size > 0 && selectedIds.size < matched.length;
  }, [withConditions, selectedIds.size, matched.length]);

  // Rows call this with a stable identity so memoized rows skip re-rendering on unrelated changes.
  const latest = useRef({ selection, conditions, onSelectionChange });
  latest.current = { selection, conditions, onSelectionChange };
  const toggleStudent = useCallback((id: string) => { const current = latest.current; current.onSelectionChange(toggleTargetStudent(current.selection, current.conditions, id)); }, []);
  const toggleCondition = (key: ConditionKey, id: string) => {
    const values = conditions[key];
    onConditionsChange({ ...conditions, [key]: values.includes(id) ? values.filter(value => value !== id) : [...values, id] });
  };

  if (error) return <AsyncStateNotice error={error} isLoading={false} isPending={false} message="발송 대상 학생을 불러오지 못했습니다." onRetry={onRetry} />;
  if (isLoading) return <p className={styles.hint} role="status">발송 대상 학생을 불러오는 중입니다.</p>;
  if (students.length === 0) return <p className={styles.hint}>보낼 수 있는 재원생이 없습니다.</p>;

  return <div className={styles.picker}>
      <input aria-label="이름 검색" className={styles.search} disabled={disabled || selectedOnly} onChange={event => setSearch(event.target.value)} placeholder="이름 검색" type="search" value={selectedOnly ? "" : search} />
    <details className={styles.conditions}>
      <summary>반·학년·담당 선생님 조건{withConditions && " (적용 중)"}</summary>
    <ConditionGroup disabled={disabled} legend="반" onToggle={id => toggleCondition("classIds", id)} options={options.classes} selected={conditions.classIds} />
    <ConditionGroup disabled={disabled} legend="학년" onToggle={id => toggleCondition("grades", id)} options={options.grades.map(grade => ({ id: grade, label: grade }))} selected={conditions.grades} />
    <ConditionGroup disabled={disabled} legend="담당 선생님" onToggle={id => toggleCondition("instructorIds", id)} options={options.instructors} selected={conditions.instructorIds} />
    </details>
    <div className={styles.matchBar}>
      <p aria-live="polite" role="status">{withConditions ? <>조건에 맞는 학생 <strong>{matched.length}명</strong>{excludedCount > 0 && ` · ${excludedCount}명 제외`}</> : "반·학년·담당 선생님을 고르면 조건에 맞는 학생이 모두 선택됩니다. 한 명씩 고를 수도 있습니다."}</p>
      {withConditions && <button className={`ghost-button ${styles.textButton}`} disabled={disabled} onClick={() => { onConditionsChange({ classIds: [], grades: [], instructorIds: [] }); onSelectionChange(setMatchAll(true)); }} type="button">조건 지우기</button>}
    </div>
    <div className={styles.listTools}>
      <label className={styles.selectAll}><input checked={withConditions && matched.length > 0 && selectedIds.size === matched.length} disabled={disabled || !withConditions || matched.length === 0} onChange={() => onSelectionChange(setMatchAll(!(allMode && excludedCount === 0)))} ref={selectAll} type="checkbox" />조건에 맞는 학생 모두 선택</label>
    </div>
    {(selectedOnly || deferredSearch || selectedIds.size > 0) && <div className={styles.selectionReview}>
      <span role="status">{!selectedOnly && deferredSearch && `검색 결과 ${visible.length}명 · `}선택한 학생 총 {selectedIds.size}명</span>
      <button ref={reviewButton} className="ghost-button" type="button" disabled={disabled} onClick={() => setSelectedOnly(value => !value)}>
        {selectedOnly ? "목록으로 돌아가기" : "선택한 학생만 보기"}
      </button>
    </div>}
    <fieldset className={styles.listField} disabled={disabled}>
      <legend className="sr-only">학생 선택</legend>
      {visible.length > 0
        ? <ul aria-label="발송 대상 학생" className={styles.list} onChangeCapture={event => {
          if (!selectedOnly || !(event.target instanceof HTMLInputElement)) return;
          const row = event.target.closest("li");
          const adjacent = row?.nextElementSibling ?? row?.previousElementSibling;
          (adjacent?.querySelector("input") ?? reviewButton.current)?.focus();
        }}>{visible.map(student => <StudentRow label={studentLabel(student)} checked={selectedIds.has(student.id)} disabled={disabled} key={student.id} onToggle={toggleStudent} student={student} />)}</ul>
        : <p className={styles.hint}>{selectedOnly ? "선택한 학생이 없습니다." : deferredSearch ? "이름이 일치하는 학생이 없습니다." : "조건에 맞는 학생이 없습니다."}</p>}
    </fieldset>
  </div>;
}
