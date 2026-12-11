import { useEffect, useState } from "react";
import { contestRegistrationStatusLabel, type ContestRegistration, type ContestRegistrationStatus, type SaveContestRegistration } from "../../entities/contest/contest-registrations";
import type { StudentContestRecord } from "../../entities/student/api/student-contest-record-repository";
import { Modal } from "../../shared/ui/Modal";
import styles from "./ContestRegistrationEditor.module.css";

type StudentOption = { id: string; name: string; grade: string | null };
export type RegistrationActions = {
  saveRegistration: { execute: (input: SaveContestRegistration) => Promise<void>; isPending: boolean };
  removeRegistration: { execute: (input: Pick<ContestRegistration, "id" | "contestId" | "version">) => Promise<void>; isPending: boolean };
  searchRegistrationStudents: (keyword: string, signal?: AbortSignal) => Promise<{ items: StudentOption[]; total: number }>;
  loadRegistrationResults: (studentId: string, contestId: string, signal?: AbortSignal) => Promise<StudentContestRecord[]>;
};

export function ContestRegistrationEditor({ contestId, initial, actions, onClose }: { contestId: string; initial: ContestRegistration | null; actions: RegistrationActions; onClose: () => void }) {
  const [studentId, setStudentId] = useState(initial?.studentId ?? "");
  const [keyword, setKeyword] = useState("");
  const [search, setSearch] = useState<{ keyword: string } | null>(null);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [total, setTotal] = useState(0);
  const [searching, setSearching] = useState(false);
  const [status, setStatus] = useState<ContestRegistrationStatus>(initial?.registrationStatus ?? "PREPARING");
  const [resultId, setResultId] = useState(initial?.resultRecordId ?? "");
  const [results, setResults] = useState<StudentContestRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultError, setResultError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const pending = actions.saveRegistration.isPending || actions.removeRegistration.isPending;
  const searchStudents = actions.searchRegistrationStudents;
  const loadResults = actions.loadRegistrationResults;
  useEffect(() => {
    if (search === null) return;
    const controller = new AbortController(); setSearching(true); setError(null);
    void searchStudents(search.keyword, controller.signal).then((page) => { if (!controller.signal.aborted) { setStudents(page.items); setTotal(page.total); } }).catch(() => { if (!controller.signal.aborted) setError("학생을 불러오지 못했습니다. 다시 검색해 주세요."); }).finally(() => { if (!controller.signal.aborted) setSearching(false); });
    return () => controller.abort();
  }, [search, searchStudents]);
  useEffect(() => {
    if (!studentId) return;
    const controller = new AbortController(); setLoading(true); setResultError(null);
    void loadResults(studentId, contestId, controller.signal).then((items) => { if (!controller.signal.aborted) setResults(items); }).catch(() => { if (!controller.signal.aborted) setResultError("결과 기록을 불러오지 못했습니다. 창을 닫고 다시 열어 주세요."); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [studentId, contestId, loadResults]);
  const run = async (action: () => Promise<void>) => { setError(null); try { await action(); onClose(); } catch (cause) { setError(cause instanceof Error ? cause.message : "저장하지 못했습니다."); } };
  return <Modal ariaLabel={initial ? "접수 수정" : "참가 학생 추가"} title={initial ? "접수 수정" : "참가 학생 추가"} dismissible={!pending} onClose={onClose}>
    <div className={styles.form}>
      {initial ? <p><strong>{initial.studentName}</strong> · {initial.grade ?? "학년 미등록"}</p> : <>
        <form onSubmit={(event) => { event.preventDefault(); setSearch({ keyword: keyword.trim() }); }} className={styles.search}><label>학생 이름<input value={keyword} onChange={(event) => setKeyword(event.target.value)} /></label><button className="ghost-button" disabled={searching || !keyword.trim()} type="submit">검색</button></form>
        {search !== null && <p role="status">{searching ? "검색 중…" : `${total}명 검색됨${total > 20 ? " · 이름을 더 입력해 범위를 좁혀 주세요." : ""}`}</p>}
        <label>학생 선택<select disabled={pending || searching} value={studentId} onChange={(event) => { setStudentId(event.target.value); setResultId(""); setResults([]); }}><option value="">학생을 검색하고 선택하세요</option>{students.map((student) => <option key={student.id} value={student.id}>{student.name} · {student.grade ?? "학년 미등록"}</option>)}</select></label>
      </>}
      <label>접수 상태<select disabled={pending} value={status} onChange={(event) => { const next = event.target.value as ContestRegistrationStatus; setStatus(next); if (next === "CANCELLED") setResultId(""); }}>{Object.entries(contestRegistrationStatusLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label>결과 기록 연결<select disabled={pending || loading || !studentId || status === "CANCELLED" || !!resultError} value={resultId} onChange={(event) => setResultId(event.target.value)}><option value="">연결하지 않음</option>{resultId && !results.some((record) => record.id === resultId) && <option value={resultId}>현재 연결된 결과 (다시 확인 필요)</option>}{results.map((record) => <option key={record.id} value={record.id}>{record.participatedOn} · {record.resultLabel}{record.award ? ` · ${record.award}` : ""}</option>)}</select></label>
      <p>{loading ? "결과 기록을 불러오는 중입니다." : status === "CANCELLED" ? "취소한 접수의 결과 연결은 해제됩니다." : "이 학생의 같은 대회 결과만 연결할 수 있습니다. 결과 기록은 학생 상세에서 작성합니다."}</p>
      {resultError && <p role="alert">{resultError}</p>}{error && <p role="alert">{error}</p>}
      {initial && <div><button className="ghost-button" disabled={pending} onClick={() => setConfirmDelete(!confirmDelete)} type="button">잘못 등록한 접수 삭제</button>{confirmDelete && <div><p>접수 명단에서 삭제합니다. 참가 취소는 접수 상태를 ‘취소’로 바꿔 주세요. 연결된 결과 기록은 삭제하지 않습니다.</p><button className="danger-button" disabled={pending} onClick={() => void run(() => actions.removeRegistration.execute(initial))} type="button">접수 삭제 확인</button></div>}</div>}
      <footer><button className="ghost-button" disabled={pending} onClick={onClose} type="button">닫기</button><button className="primary-button" disabled={pending || !studentId || loading || !!resultError || (!!resultId && !results.some((record) => record.id === resultId))} onClick={() => void run(() => actions.saveRegistration.execute({ contestId, studentId, registrationStatus: status, resultRecordId: resultId || null, ...(initial ? { id: initial.id, version: initial.version } : {}) }))} type="button">{pending ? "저장 중…" : "접수 저장"}</button></footer>
    </div>
  </Modal>;
}
