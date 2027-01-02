import { EnrollmentConflict, enrollmentConflict, transferPrompt } from "./EnrollmentConflict";
import { StudentLink } from "../../entities/StudyLinks";
import { ChevronLeft, ChevronRight, Users, Plus, X } from "lucide-react";
import { isApiError } from "../../shared/api/api-error";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import { IconButton } from "../../shared/ui/IconButton";
import { useEffect, useId, useRef, useState } from "react";
import type { ClassRoster, EnrollmentCandidatePage } from "../../entities/schedule/api/student-assignment-repository";
import type { ScheduleRosterStudent } from "../../entities/schedule/api/schedule-mapper";
import { getKoreaDateTimeParts } from "../../shared/lib/korea-date";
import type { StudentAssignmentCommands } from "./StudentAssignmentDrawer";
import styles from "./InlineRoster.module.css";

type Props = {
  classId: string;
  className: string;
  sessionId?: string;
  roster: ScheduleRosterStudent[];
  commands: StudentAssignmentCommands;
};

export function StudentGrade({ grade }: { grade: string }) {
  return grade && grade !== "학년 미등록" ? <small className={styles.grade}>{grade}</small> : null;
}

export function RosterNames({ roster, removal }: {
  roster: ScheduleRosterStudent[];
  removal?: { label: string; pending: boolean; onRemove: (id: string) => void };
}) {
  return <>{roster.map((student) => <span key={student.id} className={styles.student}>
    <StudentLink {...student} />
    <StudentGrade grade={student.grade} />
    {student.temporary && <small>임시</small>}
    {removal && <button type="button" className={styles.remove} disabled={removal.pending}
      aria-label={[student.name, student.grade, removal.label].filter(Boolean).join(" ")}
      onClick={() => removal.onRemove(student.id)}><X aria-hidden="true" size={13} strokeWidth={3} /></button>}
  </span>)}</>;
}

export function InlineRoster({ open, onOpen, onClose, slot, ...props }: Props & {
  slot: string; open: boolean; onOpen: () => void; onClose: () => void;
}) {
  const trigger = useRef<HTMLDivElement>(null);
  const close = () => {
    onClose();
    requestAnimationFrame(() => trigger.current?.querySelector("button")?.focus({ preventScroll: true }));
  };
  if (open) return <RosterEditor {...props} onClose={close} />;
  return <div ref={trigger} className={styles.trigger} data-board={!props.sessionId}>
    <RosterNames roster={props.roster} />
    <IconButton plain label={`${props.className} ${slot} 학생 명단 편집`} onClick={onOpen}>
      <Users size={17} aria-hidden="true" />
    </IconButton>
  </div>;
}

function RosterEditor({ classId, className, sessionId, roster, commands, onClose }: Props & { onClose: () => void }) {
  const confirm = useConfirmation();
  const [scope, setScope] = useState<"session" | "regular">(sessionId ? "session" : "regular");
  const targetSession = scope === "session" ? sessionId : undefined;
  const [regular, setRegular] = useState<ClassRoster | null>(null);
  const [query, setQuery] = useState("");
  const name = query.trim();
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<EnrollmentCandidatePage | null>(null);
  const [resultKey, setResultKey] = useState("");
  const [page, setPage] = useState(0);
  const searchKey = JSON.stringify([classId, targetSession, name, revision, page]);
  const [index, setIndex] = useState(-1);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [enterKey, setEnterKey] = useState("");
  const [adding, setAdding] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const busy = useRef(false);
  const attempt = useRef({ signature: "", key: "" });
  const listId = useId();
  const search = commands.searchEnrollmentCandidates.execute;
  const load = commands.loadRoster.execute;
  const ready = resultKey === searchKey ? result : null;

  useEffect(() => { (adding ? input : addButton).current?.focus(); }, [adding]);
  useEffect(() => {
    if (targetSession) return;
    let current = true;
    setRegular(null);
    load(classId).then((value) => { if (current) setRegular(value); })
      .catch(() => { if (current) setError("정규 명단을 불러오지 못했습니다."); });
    return () => { current = false; };
  }, [classId, load, targetSession, revision]);

  useEffect(() => {
    if (!adding) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      search({ classId, query: name, sessionId: targetSession, size: 12, page, signal: controller.signal })
        .then((page) => {
          if (!controller.signal.aborted) { setResult(page); setResultKey(searchKey); }
        }).catch(() => {
          if (!controller.signal.aborted) { setError("원생을 검색하지 못했습니다."); setEnterKey(""); }
        });
    }, 140);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [adding, classId, name, page, search, searchKey, targetSession]);

  const regularStudents = regular?.items.map((s) => ({ id: s.studentId, name: s.studentName, grade: s.grade, temporary: s.temporary }));
  const members = targetSession ? roster : regularStudents ?? [];
  const candidates = ready?.items ?? [];
  const withdrawn = name ? ready?.withdrawnMatches ?? [] : [];
  const canCreate = Boolean(name && !withdrawn.length && ready?.canCreateTemporary);
  const optionCount = candidates.length + Number(canCreate);
  const exact = candidates.filter((s) => s.name.trim().toLocaleLowerCase() === name.toLocaleLowerCase());
  const ambiguous = exact.length > 1;
  const suggested = withdrawn.length ? -1 : canCreate ? candidates.length : exact.length === 1 ? candidates.indexOf(exact[0]) : -1;
  const activeIndex = index >= 0 && index < optionCount ? index : suggested;

  const write = async (kind: "add" | "remove" | "temporary" | "separate", studentId?: string) => {
    if (busy.current) return;
    const effectiveDate = getKoreaDateTimeParts().date;
    const student = kind === "add" ? candidates.find(s => s.studentId === studentId) : undefined;
    const conflict = student && enrollmentConflict(student, classId);
    if (student && conflict) {
      if (!targetSession && !conflict.source) {
        setError("겹치는 수업을 확인한 뒤 다시 시도해 주세요.");
        return;
      }
      const approved = await confirm(!targetSession && conflict.source ? transferPrompt(student, conflict.source, className) : {
        title: "오늘 수업에만 추가할까요?",
        description: `${student.name} 학생의 수업 시간이 겹칩니다. ‘${className}’에 오늘만 추가하고 기존 정규 수강은 그대로 유지합니다.`,
        confirmLabel: "오늘만 추가",
        destructive: false,
      });
      if (!approved || busy.current) return;
    }
    const source = conflict?.source ?? regular?.items.find((s) => s.studentId === studentId);
    const signature = JSON.stringify([kind, classId, targetSession, studentId, source?.enrollmentId, source?.enrollmentVersion, name, effectiveDate]);
    if (signature !== attempt.current.signature) attempt.current = { signature, key: crypto.randomUUID() };
    const idempotencyKey = attempt.current.key;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      if (kind === "temporary" || kind === "separate") {
        await commands.addTemporary.execute({ classId, sessionId: targetSession, name, idempotencyKey, confirmNewStudent: kind === "separate" });
      } else if (studentId && targetSession) {
        await commands.changeSessionStudent.execute({ classId, sessionId: targetSession, studentId, included: kind === "add" });
      } else if (studentId && kind === "add" && !conflict) {
        await commands.updateEnrollments.execute({ kind, classId, studentIds: [studentId], effectiveDate, idempotencyKey });
      } else if (source) {
        await commands.updateEnrollments.execute({ kind: conflict ? "transfer" : "remove", classId,
          sources: [{ enrollmentId: source.enrollmentId, enrollmentVersion: source.enrollmentVersion }], effectiveDate, idempotencyKey });
      }
      attempt.current = { signature: "", key: "" };
      if (kind !== "remove") setAdding(false);
      setEnterKey("");
      setPage(0);
      setQuery("");
      setIndex(-1);
      setRevision((n) => n + 1);
    } catch (cause) {
      if (!targetSession && conflict?.source && isApiError(cause) && cause.status === 409) {
        setIndex(-1);
        setEnterKey("");
        setRevision((n) => n + 1);
        setError("수강 정보가 변경되었습니다. 최신 명단에서 이동할 반을 다시 확인해 주세요.");
      } else {
        setError(cause instanceof Error ? cause.message : "학생 명단을 저장하지 못했습니다.");
      }
    } finally {
      busy.current = false;
      setPending(false);
      requestAnimationFrame(() => (input.current ?? addButton.current)?.focus({ preventScroll: true }));
    }
  };
  const requestSeparate = async () => {
    if (busy.current || !withdrawn.length || !ready?.canCreateSeparateTemporary) return;
    const approved = await confirm({
      title: "동명이인을 임시 원생으로 추가할까요?",
      description: `‘${name}’ 학생을 ‘${className}’ ${targetSession ? "오늘 수업에만" : "정규 수강생으로"} 추가합니다. 퇴원생의 기존 기록은 이어지지 않습니다.`,
      confirmLabel: "임시 원생 추가",
      destructive: false,
    });
    if (approved) await write("separate");
  };
  const requestRemoval = async (id: string) => {
    const student = members.find((member) => member.id === id);
    if (!student || busy.current) return;
    const label = [student.name, student.grade].filter(Boolean).join(" ");
    const approved = await confirm({
      title: targetSession ? "오늘 수업에서만 제외할까요?" : "정규 수강을 종료할까요?",
      description: targetSession
        ? `${label} 학생을 오늘 ‘${className}’ 수업에서만 제외합니다. 정규 수강은 유지됩니다.`
        : `${label} 학생의 ‘${className}’ 정규 수강을 오늘부터 종료합니다. 이후 수업 명단에서도 빠집니다.`,
      confirmLabel: targetSession ? "오늘만 제외" : "정규 수강 종료",
      destructive: true,
    });
    if (approved) await write("remove", id);
  };
  const choose = (i: number) => {
    if (i < 0 || !ready || busy.current) return;
    if (i === candidates.length && canCreate) void write("temporary");
    else if (candidates[i]) void write("add", candidates[i].studentId);
  };
  const chooseRef = useRef(choose);
  chooseRef.current = choose;
  useEffect(() => {
    if (!ready || enterKey !== searchKey) return;
    setEnterKey("");
    chooseRef.current(activeIndex);
  }, [activeIndex, enterKey, ready, searchKey]);

  return <div className={styles.editor} role="group" aria-label={className + " 학생 편집"}
    onKeyDown={(event) => { if (event.key === "Escape" && !event.nativeEvent.isComposing && !busy.current) { event.stopPropagation(); onClose(); } }}>
    <div className={styles.header}><strong>학생 {targetSession || regular ? members.length + "명" : "명단"}</strong>
      <button type="button" disabled={pending} aria-label="명단 편집 닫기" onClick={onClose}><X size={16} aria-hidden="true" /></button></div>
    {sessionId && <div className={styles.scopes} role="group" aria-label="적용 범위">
      {(["session", "regular"] as const).map((s) => <button key={s} type="button" disabled={pending}
        aria-pressed={scope === s} onClick={() => { setScope(s); setPage(0); setError(""); setIndex(-1); setEnterKey(""); input.current?.focus(); }}>
        {s === "session" ? "오늘만" : "정규 수강"}</button>)}</div>}
    <div className={styles.members}>
      <RosterNames roster={members} removal={{
        label: targetSession ? "오늘 명단에서 제외" : "정규 수강에서 제외",
        pending, onRemove: (id) => void requestRemoval(id),
      }} />
      {!adding && <button type="button" ref={addButton} className={styles.addStudent} disabled={pending}
        onClick={() => setAdding(true)}><Plus size={14} aria-hidden="true" />학생 추가</button>}
    </div>
    {adding && <>
    <input ref={input} type="text" autoComplete="off" maxLength={50} className={styles.input}
      aria-label="학생 이름 입력" placeholder="학생 이름 입력" role="combobox" aria-autocomplete="list"
      aria-controls={listId} aria-expanded={Boolean(ready && optionCount)} readOnly={pending}
      aria-activedescendant={activeIndex >= 0 ? listId + "-" + activeIndex : undefined}
      value={query} onChange={(event) => { setQuery(event.target.value); setPage(0); setIndex(-1); setEnterKey(""); setError(""); }}
      onKeyDown={(event) => {
        if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229 || busy.current) return;
        if (event.key === "Enter") { event.preventDefault(); if (ready) choose(activeIndex); else if (name) setEnterKey(searchKey); }
        if (optionCount && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
          event.preventDefault();
          const next = event.key === "ArrowDown" ? (activeIndex + 1) % optionCount : (activeIndex <= 0 ? optionCount - 1 : activeIndex - 1);
          setIndex(next); document.getElementById(listId + "-" + next)?.scrollIntoView({ block: "nearest" });
        }
      }} />
    <div id={listId} role="listbox" aria-label="원생 검색 결과" className={styles.options}>
      {candidates.map((s, i) => <button key={s.studentId} id={listId + "-" + i} type="button" role="option"
        aria-selected={i === activeIndex} tabIndex={-1} disabled={pending} onClick={() => choose(i)}>
        <strong>{s.name}{s.temporary && <small>임시</small>}</strong>
        <span>{s.grade} · {s.activeEnrollments.map((e) => e.className).join(", ") || "배정된 반 없음"}</span>
        <EnrollmentConflict student={s} targetId={classId} today={Boolean(targetSession)} />
      </button>)}
      {canCreate && <button id={listId + "-" + candidates.length} type="button" role="option" tabIndex={-1}
        aria-selected={activeIndex === candidates.length} disabled={pending} onClick={() => choose(candidates.length)}>
        <strong>‘{name}’ 임시 원생으로 추가</strong><span>{targetSession ? "오늘만" : "정규 수강"} · {activeIndex === candidates.length ? "Enter로 추가" : "선택하여 추가"}</span></button>}
    </div>
    {withdrawn.length > 0 && <div className={styles.withdrawn}>
      <strong role="status">같은 이름의 퇴원생이 있습니다.</strong>
      {withdrawn.map((student) => <StudentLink key={student.studentId} id={student.studentId}
        name={`${student.name} (${student.grade || "학년 미등록"}) 학생 정보에서 재등록`} />)}
      {ready?.canCreateSeparateTemporary && <button className="ghost-button" type="button" disabled={pending}
        onClick={() => void requestSeparate()}>다른 학생으로 임시 등록</button>}
    </div>}
    {ready && ready.totalPages > 1 && <div className={styles.pagination}>
      <IconButton label="이전" type="button" disabled={pending || page === 0} onClick={() => { setPage(page - 1); setIndex(-1); }}><ChevronLeft aria-hidden="true" size={18} /></IconButton>
      <span>{page + 1} / {ready.totalPages}</span>
      <IconButton label="다음" type="button" disabled={pending || page + 1 >= ready.totalPages} onClick={() => { setPage(page + 1); setIndex(-1); }}><ChevronRight aria-hidden="true" size={18} /></IconButton>
    </div>}
    {!error && <span role="status" className={styles.message}>{pending ? "저장 중…" : !ready ? "검색 중…" : withdrawn.length ? "" : !optionCount ? "추가할 원생이 없습니다." : ambiguous && activeIndex < 0 ? "동명이인입니다. 학년과 반을 확인해 선택하세요." : ""}</span>}
    </>}
    {error && <div className={styles.message} role="alert">{error} <button type="button" onClick={() => { setError(""); setRevision((n) => n + 1); }}>다시 조회</button></div>}
  </div>;
}
