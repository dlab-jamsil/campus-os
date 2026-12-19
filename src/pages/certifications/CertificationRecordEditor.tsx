import { certificationDates, withCertificationStatus } from "../../entities/student/certification-dates";
import { SearchableSelect } from "../../shared/ui/SearchableSelect";
import { useEffect, useState } from "react";
import { statusLabels, type CertificationMaster, type StudentCertification } from "../../entities/student/api/student-certification-mapper";
import type { StudentCertificationInput } from "../../entities/student/api/student-certification-repository";
import { StudentRecordPicker, type SearchStudents } from "../../features/student-records/StudentRecordPicker";
import { Modal } from "../../shared/ui/Modal";
import styles from "./CertificationRecordEditor.module.css";

export type StudentEditor = {
  search: SearchStudents;
  findRecord: (id: string, certificationId: string, signal: AbortSignal) => Promise<StudentCertification | null>;
  saveForStudent: {
    execute: (data: { id: string; record: StudentCertification | null; input: StudentCertificationInput }) => Promise<void>;
    isPending: boolean;
  };
};

export function CertificationRecordEditor({ initialId, masters, actions, onClose }: {
  initialId: string; masters: CertificationMaster[]; actions: StudentEditor; onClose: () => void;
}) {
  const [masterId, setMasterId] = useState(initialId);
  const master = masters.find(item => item.id === masterId);
  const [id, setId] = useState("");
  const [record, setRecord] = useState<StudentCertification | null>(null);
  const [input, setInput] = useState<StudentCertificationInput | null>(null);
  const [error, setError] = useState("");
  const { findRecord, saveForStudent } = actions;
  const pending = saveForStudent.isPending;
  useEffect(() => {
    if (!id || !masterId) return;
    const controller = new AbortController();
    void findRecord(id, masterId, controller.signal).then((current) => {
      if (controller.signal.aborted) return;
      setRecord(current);
      setInput({
        certificationId: masterId, status: current?.status ?? "APPLIED",
        targetDate: current?.targetDate ?? null, acquiredAt: current?.acquiredAt ?? null, memo: current?.memo ?? null,
      });
    }).catch(() => { if (!controller.signal.aborted) setError("기록을 불러오지 못했습니다. 학생을 다시 선택해 주세요."); });
    return () => controller.abort();
  }, [id, masterId, findRecord]);

  const save = async () => {
    if (!master || !input || !id || pending) return;
    setError("");
    try {
      await saveForStudent.execute({ id, record, input: { ...input, memo: input.memo?.trim() || null, ...certificationDates(input, record?.targetDate) } });
      onClose();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "기록을 저장하지 못했습니다."); }
  };
  return <Modal title="학생 신청·취득 등록" ariaLabel="학생 신청·취득 등록" dismissible={!pending} onClose={onClose}>
    <div className={styles.editor}>
      <div role="group" aria-label="자격증" className={styles.editor}>
        <span>자격증</span>
        <SearchableSelect ariaLabel="자격증 선택" placeholder="자격증을 선택하세요" listPlacement="inline"
          value={master?.id ?? ""} autoFocus={!initialId} disabled={pending}
          options={masters.map(item => ({ value: item.id, label: item.name, description: item.issuer ?? undefined }))}
          onChange={next => {
            if (next === masterId) return;
            setMasterId(next); setInput(null); setRecord(null); setError("");
          }} />
      </div>
      {master && <StudentRecordPicker search={actions.search} value={id} disabled={pending} onChange={(next) => {
        setId(next); setRecord(null); setInput(null); setError("");
      }} />}
      {id && !input && !error && <p role="status">기록을 불러오는 중입니다.</p>}
      {input && <>
        <fieldset disabled={pending}>
          <legend>{record ? "현재 상태 · " + record.statusLabel : "자격증 상태"}</legend>
          <div>{Object.entries(statusLabels).map(([value, label]) =>
            <button key={value} type="button" aria-pressed={input.status === value}
              className={input.status === value ? "primary-button" : "ghost-button"}
              onClick={() => setInput(withCertificationStatus(input, value as StudentCertificationInput["status"]))}>{label}</button>)}</div>
        </fieldset>
        {input.status === "PREPARING" && <label>목표일<input disabled={pending} type="date" value={input.targetDate ?? ""} onChange={(event) => setInput({ ...input, targetDate: event.target.value || null })} /></label>}
        {input.status === "ACQUIRED" && <label>취득일 (필수)<input required disabled={pending} type="date" value={input.acquiredAt ?? ""} onChange={(event) => setInput({ ...input, acquiredAt: event.target.value || null })} /></label>}
        <label>내부 메모<textarea disabled={pending} rows={2} maxLength={500} value={input.memo ?? ""} onChange={(event) => setInput({ ...input, memo: event.target.value })} /></label>
      </>}
      {error && <p role="alert">{error}</p>}
      <footer>
        <button type="button" className="ghost-button" disabled={pending} onClick={onClose}>취소</button>
        <button type="button" className="primary-button" disabled={pending || !master || !input || (input.status === "ACQUIRED" && !input.acquiredAt)} onClick={() => void save()}>기록 저장</button>
      </footer>
    </div>
  </Modal>;
}
