import { StudentSearchSelect } from "../../shared/ui/StudentSearchSelect";
import { IconButton } from "../../shared/ui/IconButton";
import { useCommandFeedback } from "../../shared/lib/command-feedback";
import { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import type { OperationFilters, OperationStudentCandidate, WriteOperationInput } from "../../entities/operation/api/operation-log-repository";
import type { MentionableAccount, OperationCategory, OperationLog, OperationType } from "../../entities/operation/api/operation-log-mapper";
import { getKoreaDateTimeParts } from "../../shared/lib/korea-date";
import { PanelHeading } from "../../shared/ui/Panel";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { LoadingSkeleton } from "../../shared/ui/LoadingSkeleton";
import { Pagination } from "../../shared/ui/Pagination";
import { OperationRecordFeed } from "./OperationRecordFeed";
import layout from "./OperationWorkspace.module.css";
import { OperationRows } from "./OperationRows";
import { StudentAtSearch } from "./StudentAtSearch";
import styles from "./OperationLogPanel.module.css";

import type { OperationRecordActions } from "./OperationRecordBody";

export type FilterStudents = {
  data: OperationStudentCandidate[]; query: string; setQuery: (query: string) => void;
  isLoading: boolean; error: Error | null; retry: () => void;
};

type Props = OperationRecordActions & {
  onDraftChange?: (hasDraft: boolean) => void;
  currentAccountId: string; error: Error | null; filters: OperationFilters; isLoading: boolean; isPending: boolean;
  mentionables: MentionableAccount[]; onAddOperationLog: (input: WriteOperationInput) => Promise<OperationLog>;
  filterStudents: FilterStudents;
  onConfirmOperationLog: (log: OperationLog) => Promise<void>; onRetry: () => void; onRetryStudents: () => void; onSearchStudents: (query: string) => void; onUpdateFilters: (filters: Partial<OperationFilters>) => void;
  pagination: { page: number; totalElements: number; totalPages: number }; query?: string; rows: OperationLog[]; studentError: Error | null; students: OperationStudentCandidate[]; studentsLoading: boolean; todayOnly?: boolean; confirmInHandoffs?: boolean;
};
const records: { type: OperationType; category: OperationCategory; label: string }[] = [
  { type: "general", category: "general", label: "일반 공유" }, { type: "facility", category: "facility", label: "시설" },
  { type: "class-note", category: "class", label: "수업 메모" }, { type: "guardian-contact", category: "consultation", label: "보호자 연락" },
  { type: "student-absence", category: "class", label: "학생 불참" }, { type: "makeup-request", category: "class", label: "보강 요청" },
  { type: "instructor-handoff", category: "notice", label: "강사 전달" }, { type: "class-cancellation", category: "class", label: "휴강" }, { type: "makeup-class", category: "class", label: "보강" },
];
const categoryFilters: { value?: OperationCategory; label: string }[] = [{ label: "전체" }, { value: "general", label: "일반" }, { value: "consultation", label: "보호자 연락" }, { value: "class", label: "수업" }, { value: "notice", label: "강사 전달" }, { value: "facility", label: "시설" }];
const composerCategories = categoryFilters.filter((item): item is { value: OperationCategory; label: string } => Boolean(item.value));
const studentRequiredTypes = new Set<OperationType>(["guardian-contact", "student-absence", "makeup-request", "makeup-class"]);
const shiftDate = (date: string, amount: number) => { const value = new Date(`${date}T12:00:00+09:00`); value.setUTCDate(value.getUTCDate() + amount); return value.toISOString().slice(0, 10); };
const occurredAtForDate = (date: string) => `${date}T${getKoreaDateTimeParts().time}:00+09:00`;

const awaitsConfirmation = (row: OperationLog) => row.mentions.some((account) => !account.confirmedAt);

export function OperationLogPanel({ filterStudents, onDraftChange, currentAccountId, error, filters, isLoading, isPending, mentionables, onAddOperationLog, onConfirmOperationLog, onRetry, onRetryStudents, onSearchStudents, onUpdateFilters, pagination, query = "", rows, studentError, students, studentsLoading, todayOnly = false, confirmInHandoffs = false, onEditOperationLog, onLoadOperationHistory, isAdmin }: Props) {
  const feedback = useCommandFeedback();
  const currentDate = getKoreaDateTimeParts().date;
  const [chosen, setChosen] = useState<OperationStudentCandidate>();
  const choices = chosen && chosen.id === filters.studentId && !filterStudents.query && !filterStudents.data.some(item => item.id === chosen.id)
    ? [chosen, ...filterStudents.data] : filterStudents.data;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const selectedDate = filters.from ?? currentDate;
  const [recordType, setRecordType] = useState<OperationType>("class-note");
  const [recordCategory, setRecordCategory] = useState<OperationCategory>("class");
  const [relatedStudentId, setRelatedStudentId] = useState("");
  const [composing, setComposing] = useState(false);
  const expanded = !todayOnly || composing;
  const [message, setMessage] = useState("");
  const hasDraft = Boolean(message.trim());
  useEffect(() => {
    onDraftChange?.(hasDraft);
    return () => onDraftChange?.(false);
  }, [hasDraft, onDraftChange]);
  const [mentions, setMentions] = useState<string[]>([]);
  const [mentionOpen, setMentionOpen] = useState(false);
  const [saveError, setSaveError] = useState("");
  const savingRef = useRef(false);
  const requiresStudent = studentRequiredTypes.has(recordType);
  const availableTypes = records.filter((item) => item.category === recordCategory);
  // 홈에서는 아직 확인되지 않은 전달을 맨 위에 고정한다. 확인하면 시간순 자리로 돌아간다.
  const visibleRows = todayOnly ? [...rows].sort((left, right) => Number(awaitsConfirmation(right)) - Number(awaitsConfirmation(left))) : rows;
  useEffect(() => { const date = todayOnly ? currentDate : selectedDate; onUpdateFilters({ from: date, to: date, keyword: query || undefined }); }, [currentDate, onUpdateFilters, query, selectedDate, todayOnly]);
  const submitMessage = async () => {
    if (isPending || savingRef.current || !message.trim() || (requiresStudent && !relatedStudentId)) return;
    savingRef.current = true; setSaveError("");
    const selected = records.find((item) => item.type === recordType) ?? records[0];
    try { await onAddOperationLog({ category: selected.category, type: selected.type, content: message.trim(), relatedStudentId: relatedStudentId || undefined, mentionedAccountIds: mentions, occurredAt: occurredAtForDate(selectedDate) }); } catch (cause) { feedback?.handled(cause); setSaveError(cause instanceof Error ? cause.message : "저장하지 못했습니다. 다시 시도해 주세요."); return; } finally { savingRef.current = false; }
    setComposing(false);
    setMessage("");
    setRelatedStudentId("");
    setMentions([]);
    setMentionOpen(false);
  };

  return (
    <article className={["section-panel", styles.panel, todayOnly ? styles.todayOnly : layout.workspace].filter(Boolean).join(" ")}>
      <PanelHeading title={todayOnly ? "오늘 공유된 내용" : "오늘은 어떤 일이 있었나요?"} />
      <AsyncStateNotice className={styles.notice} error={error} isLoading={isLoading} isPending={isPending} onRetry={onRetry} />
      <div className={todayOnly ? undefined : layout.layout}>
      {!todayOnly && <aside className={layout.filters} data-open={filtersOpen}>
          <button type="button" className={layout.toggle} aria-expanded={filtersOpen} onClick={() => setFiltersOpen(open => !open)}>
            {filtersOpen ? "필터 접기" : "필터 열기"} · {selectedDate === currentDate ? "오늘" : selectedDate}
            {Boolean(filters.category || filters.studentId || filters.type || filters.unconfirmedOnly) && " (조건 적용 중)"}
          </button>
          <h3>찾기</h3>
          {(filters.category || filters.studentId || filters.type || filters.unconfirmedOnly || selectedDate !== currentDate) &&
            <IconButton label="필터 초기화" type="button" onClick={() => onUpdateFilters({ from: currentDate, to: currentDate, category: undefined, studentId: undefined, type: undefined, unconfirmedOnly: false, page: 0 })}><RotateCcw aria-hidden="true" size={17} /></IconButton>}
          <div className={styles.dateBar}>
            <button className={selectedDate === currentDate ? styles.active : ""} onClick={() => onUpdateFilters({ from: currentDate, to: currentDate })} type="button">오늘</button>
            <button className={selectedDate === shiftDate(currentDate, -1) ? styles.active : ""} onClick={() => { const date = shiftDate(currentDate, -1); onUpdateFilters({ from: date, to: date }); }} type="button">어제</button>
            <input aria-label="운영기록 날짜" max={currentDate} onChange={(event) => onUpdateFilters({ from: event.target.value, to: event.target.value })} type="date" value={selectedDate} />
          </div>
          <div className={styles.filterBar} aria-label="운영기록 필터">
            {categoryFilters.map((item) => (
              <button aria-pressed={filters.category === item.value} className={filters.category === item.value ? styles.active : ""} key={item.label} onClick={() => onUpdateFilters({ category: item.value })} type="button">
                {item.label}
              </button>
            ))}
            <select aria-label="운영기록 유형 필터" onChange={(event) => onUpdateFilters({ type: (event.target.value || undefined) as OperationType | undefined })} value={filters.type ?? ""}><option value="">전체 유형</option>{records.map((item) => <option key={item.type} value={item.type}>{item.label}</option>)}</select>
            <StudentSearchSelect ariaLabel="운영기록 학생 필터" students={choices} value={filters.studentId ?? ""}
              clearLabel={filterStudents.query.trim() ? undefined : "전체 학생"}
              remote={{ query: filterStudents.query, onQueryChange: filterStudents.setQuery, onDismiss: () => filterStudents.setQuery(""),
                status: filterStudents.isLoading ? "loading" : filterStudents.error ? "error" : "ready", onRetry: filterStudents.retry }}
              onChange={studentId => {
                setChosen(choices.find(item => item.id === studentId));
                onUpdateFilters({ studentId: studentId || undefined });
              }} />
          </div>
          <label className={layout.quick}>
              <input checked={filters.unconfirmedOnly ?? false} onChange={(event) => onUpdateFilters({ unconfirmedOnly: event.target.checked })} type="checkbox" />
              미확인만
            </label>
      </aside>}
      <div className={todayOnly ? undefined : layout.main}>
      {todayOnly && !isLoading && !error && <OperationRows currentAccountId={currentAccountId} onConfirm={confirmInHandoffs ? undefined : onConfirmOperationLog} rows={visibleRows} />}
      {!todayOnly && <button className={layout.toggle} type="button" disabled={isPending} aria-expanded={composing} onClick={() => setComposing(open => !open)}>
        {composing ? "작성 접기" : hasDraft ? "이어서 쓰기" : "기록 쓰기"}
      </button>}
      <fieldset data-collapsed={!todayOnly && !composing} disabled={isPending} className={styles.composer}>
        {expanded && <>
        <div className={styles.composerCategories} aria-label="공유 내용 카테고리">
          {composerCategories.map((item) => <button
            aria-pressed={recordCategory === item.value}
            className={recordCategory === item.value ? styles.active : ""}
            key={item.value}
            onClick={() => {
              setRecordCategory(item.value);
              setRecordType(records.find((record) => record.category === item.value)?.type ?? "general");
            }}
            type="button"
          >{item.label}</button>)}
        </div>
        <div className={styles.composerMeta}>
          <select aria-label="공유 내용 세부 유형" onChange={(event) => setRecordType(event.target.value as OperationType)} value={recordType}>{availableTypes.map((item) => <option key={item.type} value={item.type}>{item.label}</option>)}</select>
          <StudentAtSearch isLoading={studentsLoading} onChange={setRelatedStudentId} onSearch={onSearchStudents} students={students} value={relatedStudentId} />
          <button aria-expanded={mentionOpen} className={mentions.length > 0 ? styles.active : ""} onClick={() => setMentionOpen((open) => !open)} type="button">@{mentions.length > 0 ? ` ${mentions.length}` : ""}</button>
        </div>
        {mentionOpen && <div className={styles.composerMentions}>{mentionables.length === 0 ? <span>멘션할 수 있는 계정이 없습니다.</span> : mentionables.map((account) => <button aria-pressed={mentions.includes(account.id)} className={mentions.includes(account.id) ? styles.active : ""} key={account.id} onClick={() => setMentions((current) => current.includes(account.id) ? current.filter((item) => item !== account.id) : [...current, account.id])} type="button">@{account.name}</button>)}</div>}
        {requiresStudent && !relatedStudentId && <span className={styles.composerHint} role="status">이 유형은 관련 학생을 선택해야 합니다.</span>}
        {saveError && <p role="alert">{saveError} 입력 내용은 유지했습니다. 저장 버튼으로 다시 시도해 주세요.</p>}
        <span className={styles.composerHint} id="operation-save-help">Enter 줄바꿈 · Ctrl/Cmd+Enter 저장</span>
        </>}
        <div className={styles.composerInput}>
          <textarea onFocus={() => setComposing(true)} aria-describedby={expanded ? "operation-save-help" : undefined} disabled={isPending} maxLength={2000} aria-label="공유할 내용" onChange={(event) => { setComposing(true); setMessage(event.target.value); }} onKeyDown={(event) => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) { event.preventDefault(); void submitMessage(); } }} placeholder="공유할 내용을 입력하세요." rows={expanded ? 3 : 1} value={message} />
          <button aria-label="공유 내용 저장" disabled={!message.trim() || isPending || (requiresStudent && !relatedStudentId)} onClick={submitMessage} className={todayOnly && !hasDraft ? "ghost-button" : "primary-button"} type="button">{isPending ? "저장 중…" : "저장"}</button>
        </div>
      </fieldset>
      {!todayOnly && <>
      {!isLoading && !error && <OperationRecordFeed
        isPending={isPending}
        currentAccountId={currentAccountId} isAdmin={isAdmin} onEditOperationLog={onEditOperationLog} onLoadOperationHistory={onLoadOperationHistory}
        onConfirm={onConfirmOperationLog}
        rows={rows}
      />}
      {studentError && <div className="empty-state" role="status"><span>학생 선택지를 불러오지 못했습니다. 운영기록은 계속 사용할 수 있습니다.</span><button onClick={onRetryStudents} type="button">학생 선택지 다시 불러오기</button></div>}
      {studentsLoading && <LoadingSkeleton label="학생 선택지를 불러오는 중" variant="compact" />}
      <Pagination className={styles.pagination} label="운영기록 페이지" onPageChange={(page) => onUpdateFilters({ page })} page={pagination.page} summary={`${pagination.page + 1} / ${pagination.totalPages} · ${pagination.totalElements}건`} totalPages={pagination.totalPages} />
      </>}
      </div></div>
    </article>
  );
}
