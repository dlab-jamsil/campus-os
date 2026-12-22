import { getKoreaDateTimeParts } from "../../shared/lib/korea-date";
import { type ReactNode, useEffect, useState } from "react";
import { contestRegistrationStatusLabel, type ContestRegistration, type ContestRegistrationStatus, type SaveContestRegistration } from "../../entities/contest/contest-registrations";
import { StudentRecordPicker, type SearchStudents } from "../../features/student-records/StudentRecordPicker";
import { contestResultLabels, type StudentContestRecord, type StudentContestRecordInput, type ContestResult } from "../../entities/student/api/student-contest-record-repository";
import { DraftModal, DraftCancelButton } from "../../shared/ui/DraftModal";
import styles from "./ContestRegistrationEditor.module.css";

export type RegistrationActions = {
  saveRegistration: { execute: (input: SaveContestRegistration) => Promise<void>; isPending: boolean };
  removeRegistration: { execute: (input: Pick<ContestRegistration, "id" | "contestId" | "version">) => Promise<void>; isPending: boolean };
  searchRegistrationStudents: SearchStudents;
  saveResult: {
    execute: (args: { studentId: string; record: StudentContestRecord | null; input: StudentContestRecordInput }) => Promise<StudentContestRecord>;
    isPending: boolean;
  };
  loadRegistrationResults: (studentId: string, contestId: string, signal?: AbortSignal) => Promise<StudentContestRecord[]>;
};

export function ContestRegistrationEditor({ contestPicker, ready = true, contestId, initial, actions, openExisting, onClose }: { contestPicker?: ReactNode; ready?: boolean; openExisting: (id: string) => boolean; contestId: string; initial: ContestRegistration | null; actions: RegistrationActions; onClose: () => void }) {
  const title = initial ? "접수 수정" : contestPicker ? "학생 신청·수상 등록" : "참가 학생 추가";
  const defaultStatus = contestPicker ? "SUBMITTED" : "PREPARING";
  const [studentId, setStudentId] = useState(initial?.studentId ?? "");
  const [draft, setDraft] = useState<StudentContestRecordInput | null>(null);
  const [status, setStatus] = useState<ContestRegistrationStatus>(initial?.registrationStatus ?? defaultStatus);
  const [resultId, setResultId] = useState(initial?.resultRecordId ?? "");
  const [results, setResults] = useState<StudentContestRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resultError, setResultError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const pending = actions.saveResult.isPending || actions.saveRegistration.isPending || actions.removeRegistration.isPending;
  const loadResults = actions.loadRegistrationResults;
  useEffect(() => {
    if (!studentId) return;
    const controller = new AbortController(); setLoading(true); setResultError(null);
    void loadResults(studentId, contestId, controller.signal).then((items) => { if (!controller.signal.aborted) setResults(items); }).catch(() => { if (!controller.signal.aborted) setResultError("결과 기록을 불러오지 못했습니다. 창을 닫고 다시 열어 주세요."); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [studentId, contestId, loadResults]);
  const run = async (action: () => Promise<void>) => { setError(null); try { await action(); onClose(); } catch (cause) { setError(cause instanceof Error ? cause.message : "저장하지 못했습니다."); } };
  const selected = results.find((item) => item.id === resultId) ?? null;
  const [previous, setPrevious] = useState({ resultId, status });
  const editResult = (record: StudentContestRecord | null, result: ContestResult = "PARTICIPATED") => {
    setPrevious({ resultId, status });
    setConfirmDelete(false);
    setResultId(record?.id ?? "");
    setDraft({ contestId, contestName: null, participatedOn: record?.participatedOn ?? getKoreaDateTimeParts().date, result: record?.result ?? result,
      award: record?.award ?? null, division: record?.division ?? null, memo: record?.memo ?? null });
    if (status === "PREPARING") setStatus("SUBMITTED");
  };
  const save = async () => {
    let link = resultId;
    if (draft) {
      const saved = await actions.saveResult.execute({ studentId, record: selected, input: {
        ...draft, award: draft.award?.trim() || null,
      } });
      link = saved.id;
      setResults((items) => [saved, ...items.filter((item) => item.id !== saved.id)]);
      setResultId(link);
      setDraft(null);
      if (initial?.resultRecordId === link && initial.registrationStatus === status) return;
    }
    try {
      await actions.saveRegistration.execute({ contestId, studentId, registrationStatus: status, resultRecordId: link || null,
        ...(initial ? { id: initial.id, version: initial.version } : {}) });
    } catch (cause) {
      if (draft) throw new Error("결과는 저장됐지만 접수에 연결하지 못했습니다. " + (cause instanceof Error ? cause.message : "접수를 다시 저장해 주세요."));
      throw cause;
    }
  };
  const invalidResult = draft && (!draft.participatedOn || (draft.result === "AWARDED" && !draft.award?.trim()));
  return <DraftModal draft={{ studentId, draft, status, resultId }} ariaLabel={title} title={title} dismissible={!pending} onClose={onClose}>
    <div className={styles.form}>
      {contestPicker}
      {(ready || studentId) && <>
      {initial ? <p><strong>{initial.studentName}</strong> · {initial.grade ?? "학년 미등록"}</p> : <>
        <StudentRecordPicker search={actions.searchRegistrationStudents} value={studentId} disabled={pending} onChange={(id) => {
          if (id && openExisting(id)) return;
          if (studentId && studentId !== id) setStatus(defaultStatus);
          setStudentId(id); setResultId(""); setResults([]); setDraft(null); setLoading(!!id); setError(null); setResultError(null);
        }} />
      </>}
      {draft ? <p>접수 상태 · {contestRegistrationStatusLabel[status]}</p> : <>
      <label>접수 상태<select disabled={pending} value={status} onChange={(event) => { const next = event.target.value as ContestRegistrationStatus; setStatus(next); if (next === "CANCELLED") { setResultId(""); setDraft(null); } }}>{Object.entries(contestRegistrationStatusLabel).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label>결과 기록 연결<select disabled={pending || loading || !studentId || status === "CANCELLED" || !!resultError} value={resultId} onChange={(event) => { setResultId(event.target.value); setDraft(null); }}><option value="">연결하지 않음</option>{resultId && !results.some((record) => record.id === resultId) && <option value={resultId}>현재 연결된 결과 (다시 확인 필요)</option>}{results.map((record) => <option key={record.id} value={record.id}>{record.participatedOn}{record.division ? " · " + record.division : ""} · {record.resultLabel}{record.award ? ` · ${record.award}` : ""}</option>)}</select></label>
      </>}
      {loading && <p role="status">결과 기록을 불러오는 중입니다.</p>}
      {status === "CANCELLED" && <p>취소한 접수의 결과 연결은 해제됩니다.</p>}
      {studentId && !loading && !resultError && status !== "CANCELLED" && !draft && <div>
        {!selected && <button type="button" className="ghost-button" disabled={pending} onClick={() => editResult(null, "AWARDED")}>수상 등록</button>}
        <button type="button" className="ghost-button" disabled={pending} onClick={() => editResult(null)}>새 결과 기록</button>
        {selected && <button type="button" className="ghost-button" disabled={pending} onClick={() => editResult(selected)}>결과 수정</button>}
      </div>}
      {draft && <fieldset disabled={pending} className={styles.result}>
        <legend>{selected ? "결과 수정" : "새 결과 기록"}</legend>
        <div className={styles.fields}>
        <label>대회 결과<select value={draft.result} onChange={(event) => setDraft({ ...draft, result: event.target.value as ContestResult })}>
          {Object.entries(contestResultLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select></label>
        <label>참가일 (필수)<input required type="date" value={draft.participatedOn} onChange={(event) => setDraft({ ...draft, participatedOn: event.target.value })} /></label>
        <label>부문·종목<input maxLength={100} value={draft.division ?? ""} onChange={(event) => setDraft({ ...draft, division: event.target.value || null })} /></label>
        <label>수상명{draft.result === "AWARDED" && " (필수)"}<input required={draft.result === "AWARDED"} maxLength={100} value={draft.award ?? ""} onChange={(event) => setDraft({ ...draft, award: event.target.value })} /></label>
        </div>
        <label>내부 메모<textarea rows={2} maxLength={500} value={draft.memo ?? ""} onChange={(event) => setDraft({ ...draft, memo: event.target.value || null })} /></label>
        <button type="button" className="ghost-button" onClick={() => { setDraft(null); setResultId(previous.resultId); setStatus(previous.status); }}>결과 입력 취소</button>
      </fieldset>}
      {resultError && <p role="alert">{resultError}</p>}{error && <p role="alert">{error}</p>}
      {initial && !draft && <div><button className="ghost-button" disabled={pending} onClick={() => setConfirmDelete(!confirmDelete)} type="button">잘못 등록한 접수 삭제</button>{confirmDelete && <div><p>접수 명단에서 삭제합니다. 참가 취소는 접수 상태를 ‘취소’로 바꿔 주세요. 연결된 결과 기록은 삭제하지 않습니다.</p><button className="danger-button" disabled={pending} onClick={() => void run(() => actions.removeRegistration.execute(initial))} type="button">접수 삭제 확인</button></div>}</div>}
      </>}
      <footer><DraftCancelButton /><button className="primary-button" disabled={pending || !ready || !studentId || loading || !!resultError || !!invalidResult || (!!resultId && !selected)} onClick={() => void run(save)} type="button">{pending ? "저장 중…" : draft ? "접수 및 결과 저장" : "접수 저장"}</button></footer>
    </div>
  </DraftModal>;
}
