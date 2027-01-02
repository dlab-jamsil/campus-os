import { EnrollmentConflict, enrollmentConflict, transferPrompt } from "./EnrollmentConflict";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import { getKoreaDateTimeParts } from "../../shared/lib/korea-date";
import { useCallback, useEffect, useRef, useState } from "react";
import type {
  CandidateSearch,
  SessionStudentChange,
  TemporaryStudentInput,
  ClassRoster,
  EnrollmentCandidate,
  EnrollmentCandidatePage,
  EnrollmentChange,
  EnrollmentChangeResult,
} from "../../entities/schedule/api/student-assignment-repository";
import { IconButton } from "../../shared/ui/IconButton";
import { Search, UserMinus, UserPlus } from "lucide-react";
import { Modal } from "../../shared/ui/Modal";
import { LoadingSkeleton } from "../../shared/ui/LoadingSkeleton";
import styles from "./StudentAssignmentDrawer.module.css";

export type StudentAssignmentCommands = {
  addTemporary: { execute: (input: TemporaryStudentInput) => Promise<void>; isPending: boolean };
  changeSessionStudent: { execute: (input: SessionStudentChange) => Promise<void>; isPending: boolean };
  loadRoster: { execute: (classId: string) => Promise<ClassRoster>; isPending: boolean };
  searchEnrollmentCandidates: { execute: (input: CandidateSearch) => Promise<EnrollmentCandidatePage>; isPending: boolean };
  updateEnrollments: { execute: (input: EnrollmentChange) => Promise<EnrollmentChangeResult>; isPending: boolean };
};

type ClassOption = { id: string; name: string };
const today = () => getKoreaDateTimeParts().date;

export function StudentAssignmentDrawer({ classes, commands, initialClassId, onClose, onChange }: {
  classes: ClassOption[];
  commands: StudentAssignmentCommands;
  initialClassId: string;
  onClose: () => void;
  onChange: () => void;
}) {
  const title = classes.find(item => item.id === initialClassId)?.name ?? "수업";
  return <Modal ariaLabel="시간표 학생 배정" className={styles.drawer} dismissible={!commands.updateEnrollments.isPending} onClose={onClose} title={title}>
    <AssignmentContent key={initialClassId} className={title} initialClassId={initialClassId} commands={commands} onChange={onChange} />
  </Modal>;
}

export function AssignmentContent({ initialClassId: classId, className, commands, onChange }: {
  className: string;
  initialClassId: string;
  commands: StudentAssignmentCommands;
  onChange: () => void;
}) {
  const confirm = useConfirmation();
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState("");
  const selectedRow = useRef<HTMLLIElement>(null);
  useEffect(() => { selectedRow.current?.scrollIntoView({ block: "nearest" }); }, [selected]);
  const [removing, setRemoving] = useState("");
  const [roster, setRoster] = useState<ClassRoster | null>(null);
  const [candidates, setCandidates] = useState<EnrollmentCandidatePage | null>(null);
  const [query, setQuery] = useState("");
  const [sourceByStudent, setSourceByStudent] = useState<Record<string, string>>({});

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [lastAttempt, setLastAttempt] = useState<{ signature: string; key: string } | null>(null);


  const requestId = useRef(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const loadRoster = commands.loadRoster.execute;
  const searchCandidates = commands.searchEnrollmentCandidates.execute;
  const load = useCallback(async (searchQuery: string, preserveSelection = false) => {
    const id = ++requestId.current;
    setLoadFailed(false);
    try {
      const [nextRoster, nextCandidates] = await Promise.all([
        loadRoster(classId),
        adding ? searchCandidates({ classId, query: searchQuery }) : null,
      ]);
      if (id !== requestId.current) return;
      setRoster(nextRoster);
      setCandidates(nextCandidates);
      if (!preserveSelection) {
        setSourceByStudent({});
        setSelected("");
        setRemoving("");
      }
      if (!preserveSelection) setError("");
    } catch (cause) {
      if (id !== requestId.current) return;
      setRoster(null);
      setCandidates(null);
      setSelected("");
      setRemoving("");
      setSourceByStudent({});
      setLoadFailed(true);
      setError(cause instanceof Error ? cause.message : "학생 배정 정보를 불러오지 못했습니다.");
    }
  }, [adding, classId, loadRoster, searchCandidates]);

  useEffect(() => { setQuery(""); void load(""); return () => { requestId.current++; }; }, [load]);

  const applyChange = async (input: EnrollmentChange) => {
    setError("");
    setNotice("");
    const signature = JSON.stringify({ ...input, idempotencyKey: "" });
    const key = lastAttempt?.signature === signature ? lastAttempt.key : crypto.randomUUID();
    setLastAttempt({ signature, key });
    try {
      await commands.updateEnrollments.execute({ ...input, idempotencyKey: key });
      onChange();
      setNotice("학생 배정을 저장했습니다.");
      await load(query);
      setLastAttempt(null);
    } catch (cause) {
      setError(`${cause instanceof Error ? cause.message : "학생 배정을 저장하지 못했습니다."} 최신 명단을 다시 불러왔습니다. 선택과 입력값은 유지됩니다.`);
      await load(query, true);
    }
  };

  const addStudent = (student: EnrollmentCandidate) => {
    void applyChange({ kind: "add", classId, studentIds: [student.studentId], effectiveDate: today(), idempotencyKey: "" });
  };

  const transferStudent = async (student: EnrollmentCandidate) => {
    const conflict = enrollmentConflict(student, classId);
    if (conflict && (!conflict.source || !await confirm(transferPrompt(student, conflict.source, className)))) return;
    const sourceId = sourceByStudent[student.studentId]
      ?? (student.activeEnrollments.length === 1 ? student.activeEnrollments[0].enrollmentId : "");
    const source = conflict?.source ?? student.activeEnrollments.find((enrollment) => enrollment.enrollmentId === sourceId);
    if (!source) { setError(`${student.name} 학생이 현재 듣는 수업 중 이동할 수업을 선택해 주세요.`); return; }
    void applyChange({
      kind: "transfer", classId, effectiveDate: today(), idempotencyKey: "",
      sources: [{ enrollmentId: source.enrollmentId, enrollmentVersion: source.enrollmentVersion }],
    });
  };

  const removeStudent = (student: ClassRoster["items"][number]) => {
    void applyChange({
      kind: "remove", classId, effectiveDate: today(), idempotencyKey: "",
      sources: [{ enrollmentId: student.enrollmentId, enrollmentVersion: student.enrollmentVersion }],
    });
  };

  const rosterCountLabel = roster ? `${roster.activeCount}명` : "";
  const pending = commands.loadRoster.isPending || commands.searchEnrollmentCandidates.isPending || commands.updateEnrollments.isPending;

  return <section aria-label="시간표 학생 배정" className={styles.content}>
    <header><h4>{adding ? "학생 추가" : "수강생 " + rosterCountLabel}</h4>
      <button className="ghost-button" type="button" disabled={pending} onClick={() => { setAdding(!adding); setNotice(""); setCandidates(null); }}>
        {!adding && <UserPlus size={16} aria-hidden="true" />}{adding ? "명단 보기" : "학생 추가"}
      </button>
    </header>
    {notice && <p role="status">{notice}</p>}
    {error && <p className={styles.error} role="alert">{error}</p>}
    {loadFailed && <button className="ghost-button" type="button" disabled={pending} onClick={() => void load(query)}>다시 불러오기</button>}
    {!adding ? commands.loadRoster.isPending && !roster ? <LoadingSkeleton label="명단을 불러오는 중" rows={4} variant="table" /> :
      roster?.items.length === 0 ? <p>배정된 학생이 없습니다.</p> :
      <ul>{roster?.items.map(student => <li key={student.enrollmentId}>
        <div className={styles.row}>
          <span><strong>{student.studentName}</strong><small>{student.grade} · {student.effectiveFrom ? student.effectiveFrom + "부터" : "수강 시작일 미등록"}</small></span>
          <IconButton label={student.studentName + " 수업에서 제외"} type="button" disabled={pending} onClick={() => setRemoving(student.enrollmentId)}><UserMinus size={16} aria-hidden="true" /></IconButton>
        </div>
        {removing === student.enrollmentId && <div className={styles.actions}>
          <button type="button" className="ghost-button" disabled={pending} onClick={() => setRemoving("")}>취소</button>
          <button type="button" className="ghost-button" disabled={pending} onClick={() => removeStudent(student)}>오늘부터 제외</button>
        </div>}
      </li>)}</ul> : <>
      <form className={styles.search} onSubmit={event => { event.preventDefault(); if (!pending) void load(query); }}>
        <input aria-label="배정할 학생 검색" onChange={event => { setQuery(event.target.value); setCandidates(null); setSelected(""); }} placeholder="이름 또는 학년" value={query} disabled={pending} />
        <IconButton label="검색" disabled={pending} type="submit"><Search size={16} aria-hidden="true" /></IconButton>
      </form>
      {commands.searchEnrollmentCandidates.isPending && !candidates ? <LoadingSkeleton label="학생 검색 중" rows={3} variant="table" /> :
        candidates?.items.length === 0 ? <p>검색 결과가 없습니다.</p> : <ul>{candidates?.items.map(student => {
          const conflict = enrollmentConflict(student, classId);
          const enrolled = student.activeEnrollments.length > 0;
          const multiple = student.activeEnrollments.length > 1;
          const source = sourceByStudent[student.studentId] ?? "";
          const open = selected === student.studentId;
          return <li key={student.studentId} ref={open ? selectedRow : undefined}>
            <button type="button" className={styles.row} disabled={pending || Boolean(conflict && !conflict.source)} aria-expanded={conflict ? undefined : open} onClick={() => conflict?.source ? void transferStudent(student) : setSelected(open ? "" : student.studentId)}>
              <span><strong>{student.name}</strong> {student.grade}
              {enrolled && <small>{student.activeEnrollments.map(item => item.className).join(", ")}</small>}
              <EnrollmentConflict student={student} targetId={classId} /></span>
              {(!conflict || conflict.source) && <UserPlus size={16} aria-hidden="true" />}
            </button>
            {open && !conflict && <>
              {multiple && <select aria-label={student.name + " 학생이 이동할 기존 수업"} disabled={pending} value={source}
                onChange={event => setSourceByStudent({ ...sourceByStudent, [student.studentId]: event.target.value })}>
                <option value="">이동할 경우 기존 수업 선택</option>
                {student.activeEnrollments.map(item => <option key={item.enrollmentId} value={item.enrollmentId}>{item.className}</option>)}
              </select>}
              <div className={styles.actions}>
                <button className="primary-button" disabled={pending} onClick={() => addStudent(student)} type="button">{enrolled ? "유지하고 추가" : "이 수업에 추가"}</button>
                {enrolled && <button className="ghost-button" disabled={pending || (multiple && !source)} onClick={() => transferStudent(student)} type="button">이 수업으로 이동</button>}
              </div>
            </>}
          </li>;
        })}</ul>}
    </>}
  </section>;
}
