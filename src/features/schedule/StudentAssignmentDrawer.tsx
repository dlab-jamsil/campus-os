import { getKoreaDateTimeParts } from "../../shared/lib/korea-date";
import { useCallback, useEffect, useState } from "react";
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
  const [classId, setClassId] = useState(initialClassId);
  const [roster, setRoster] = useState<ClassRoster | null>(null);
  const [candidates, setCandidates] = useState<EnrollmentCandidatePage | null>(null);
  const [query, setQuery] = useState("");
  const [sourceByStudent, setSourceByStudent] = useState<Record<string, string>>( {} );
  const [effectiveDate, setEffectiveDate] = useState(today);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [lastAttempt, setLastAttempt] = useState<{ signature: string; key: string } | null>(null);

  const currentClass = classes.find((item) => item.id === classId);
  const loadRoster = commands.loadRoster.execute;
  const searchCandidates = commands.searchEnrollmentCandidates.execute;
  const load = useCallback(async (searchQuery: string, preserveSelection = false) => {
    try {
      const [nextRoster, nextCandidates] = await Promise.all([
        loadRoster(classId),
        searchCandidates({ classId, query: searchQuery }),
      ]);
      setRoster(nextRoster);
      setCandidates(nextCandidates);
      if (!preserveSelection) {
        setSourceByStudent({});
      }
      if (!preserveSelection) setError("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "학생 배정 정보를 불러오지 못했습니다.");
    }
  }, [classId, loadRoster, searchCandidates]);

  useEffect(() => { setQuery(""); void load(""); }, [load]);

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
    void applyChange({ kind: "add", classId, studentIds: [student.studentId], effectiveDate, idempotencyKey: "" });
  };

  const transferStudent = (student: EnrollmentCandidate) => {
    const sourceId = sourceByStudent[student.studentId]
      ?? (student.activeEnrollments.length === 1 ? student.activeEnrollments[0].enrollmentId : "");
    const source = student.activeEnrollments.find((enrollment) => enrollment.enrollmentId === sourceId);
    if (!source) { setError(`${student.name} 학생이 현재 듣는 수업 중 이동할 수업을 선택해 주세요.`); return; }
    void applyChange({
      kind: "transfer", classId, effectiveDate, idempotencyKey: "",
      sources: [{ enrollmentId: source.enrollmentId, enrollmentVersion: source.enrollmentVersion }],
    });
  };

  const removeStudent = (student: ClassRoster["items"][number]) => {
    void applyChange({
      kind: "remove", classId, effectiveDate, idempotencyKey: "",
      sources: [{ enrollmentId: student.enrollmentId, enrollmentVersion: student.enrollmentVersion }],
    });
  };

  const rosterCountLabel = `${roster?.activeCount ?? 0}명`;
  const pending = commands.loadRoster.isPending || commands.searchEnrollmentCandidates.isPending || commands.updateEnrollments.isPending;

  return <Modal ariaLabel="시간표 학생 배정" className={styles.drawer} dismissible={!commands.updateEnrollments.isPending} onClose={onClose} title={currentClass?.name ?? "수업"}>
    <div className={styles.content}>
      <div className={styles.controls}>
        <label><span>대상 수업</span><select aria-label="학생을 배정할 수업" disabled={pending} onChange={(event) => setClassId(event.target.value)} value={classId}>{classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label><span>적용일</span><input aria-label="학생 배정 적용일" max={today()} min={today()} onChange={(event) => setEffectiveDate(event.target.value)} type="date" value={effectiveDate} /></label>
      </div>
      <div aria-live="polite" className={styles.live}>{notice || "학생 한 명의 작업 버튼을 누르면 바로 저장됩니다."}</div>
      {error && <div className={styles.error} role="alert">{error}</div>}
      <div className={styles.columns}>
        <section className={styles.panel}>
          <header><div><h3>현재 수강생</h3><span>{rosterCountLabel} · 제외할 학생은 행의 버튼을 누르세요.</span></div></header>
          {commands.loadRoster.isPending && !roster ? <LoadingSkeleton label="명단을 불러오는 중" rows={4} variant="table" /> : roster?.items.length === 0 ? <p>배정된 학생이 없습니다.</p> : <ul>{roster?.items.map((student) => <li className={styles.rosterRow} key={student.enrollmentId}><span><strong>{student.studentName}</strong><small>{student.grade} · {student.effectiveFrom ? `${student.effectiveFrom}부터 수강` : "수강 시작일 미등록"}</small></span><button className="ghost-button" disabled={pending} onClick={() => removeStudent(student)} type="button">이 수업에서 제외</button></li>)}</ul>}
        </section>
        <section className={styles.panel}>
          <header><div><h3>학생 추가 또는 이동</h3><span>다른 수업을 유지한 채 추가할지, 기존 수업에서 이동할지 선택할 수 있습니다.</span></div></header>
          <form className={styles.search} onSubmit={(event) => { event.preventDefault(); void load(query); }}><input aria-label="배정할 학생 검색" onChange={(event) => setQuery(event.target.value)} placeholder="이름 또는 학년" value={query} /><button className="ghost-button" disabled={pending} type="submit">검색</button></form>
          {commands.searchEnrollmentCandidates.isPending && !candidates ? <p role="status">학생을 검색하는 중입니다.</p> : candidates?.items.length === 0 ? <p>검색 결과가 없습니다.</p> : <ul>{candidates?.items.map((student) => <CandidateRow disabled={pending} key={student.studentId} onAdd={() => addStudent(student)} onSourceChange={(sourceId) => setSourceByStudent((current) => ({ ...current, [student.studentId]: sourceId }))} onTransfer={() => transferStudent(student)} sourceId={sourceByStudent[student.studentId] ?? ""} student={student} />)}</ul>}
        </section>
      </div>
      <footer><span>학생 추가는 기존 수강을 유지합니다. 이동은 선택한 기존 수강을 종료하고 이 수업으로 옮깁니다.</span><button className="ghost-button" onClick={onClose} type="button">닫기</button></footer>
    </div>
  </Modal>;
}

function CandidateRow({ disabled, onAdd, onSourceChange, onTransfer, sourceId, student }: {
  disabled: boolean;
  onAdd: () => void;
  onSourceChange: (sourceId: string) => void;
  onTransfer: () => void;
  sourceId: string;
  student: EnrollmentCandidate;
}) {
  const hasEnrollments = student.activeEnrollments.length > 0;
  return <li className={styles.candidateRow}>
    <div className={styles.studentSummary}><strong>{student.name}</strong><small>{student.grade}{student.timeConflict ? " · 대상 수업과 시간이 겹칠 수 있음" : ""}</small></div>
    <p className={styles.enrollmentSummary}>{hasEnrollments ? <>현재 수강: {student.activeEnrollments.map((enrollment) => enrollment.className).join(", ")}</> : "현재 수강 중인 수업 없음"}</p>
    {student.activeEnrollments.length > 1 && <label className={styles.sourceSelect}><span>이동을 종료할 기존 수업</span><select aria-label={`${student.name} 학생이 이동할 기존 수업`} onChange={(event) => onSourceChange(event.target.value)} value={sourceId}><option value="">수업을 선택하세요</option>{student.activeEnrollments.map((enrollment) => <option key={enrollment.enrollmentId} value={enrollment.enrollmentId}>{enrollment.className}</option>)}</select></label>}
    <div className={styles.rowActions}>
      <button className="primary-button" disabled={disabled} onClick={onAdd} type="button">{hasEnrollments ? "기존 수업 유지하고 추가" : "이 수업에 추가"}</button>
      {hasEnrollments && <button className="ghost-button" disabled={disabled || (student.activeEnrollments.length > 1 && !sourceId)} onClick={onTransfer} type="button">기존 수업에서 이동</button>}
    </div>
  </li>;
}
