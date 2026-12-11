import { PermanentDeleteButton } from "../../entities/deletion/ui/PermanentDeleteButton";
import { useState } from "react";
import { Copy, Plus } from "lucide-react";
import type { AcademicSemester, UpdateSemesterInput } from "../../entities/schedule/api/schedule-repository";
import { Modal } from "../../shared/ui/Modal";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { SemesterDates } from "./SemesterDates";
import styles from "./SemesterSettingsModal.module.css";

type Props = {
  semester?: AcademicSemester;
  canSetDefault: boolean;
  isDefault: boolean;
  isPending: boolean;
  onClose: () => void;
  onCreate: () => void;
  onDuplicate: () => void;
  onDelete?: () => void;
  onSave: (input: UpdateSemesterInput) => Promise<unknown>;
  onSetDefault: (id: string) => Promise<unknown>;
};

export function SemesterSettingsModal({ semester, canSetDefault, isDefault, isPending, onClose, onCreate, onDuplicate, onDelete, onSave, onSetDefault }: Props) {
  const [name, setName] = useState(semester?.name ?? "");
  const [startDate, setStartDate] = useState(semester?.startDate ?? "");
  const [excludedDates, setExcludedDates] = useState(semester?.excludedDates ?? []);
  const [memo, setMemo] = useState(semester?.memo ?? "");
  const [error, setError] = useState("");
  const dirty = Boolean(semester && (name !== semester.name || startDate !== semester.startDate || memo !== semester.memo || excludedDates.join() !== semester.excludedDates.join()));
  const { confirmDiscard } = useUnsavedChanges(dirty);
  const valid = name.trim() && startDate && excludedDates.every((date) => date >= startDate);
  const save = async (action: () => Promise<unknown>) => {
    setError("");
    try { await action(); onClose(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "저장하지 못했습니다. 다시 시도해 주세요."); }
  };
  return <Modal title="학기 관리" onClose={() => confirmDiscard(onClose)} dismissible={!isPending}>
    <div className={styles.content}>
      <div className={styles.actions}><button className="ghost-button" disabled={isPending} onClick={() => confirmDiscard(onCreate)} type="button"><Plus aria-hidden="true" size={16} /> 새 학기 만들기</button><button className="ghost-button" disabled={isPending || !semester} onClick={() => confirmDiscard(onDuplicate)} type="button"><Copy aria-hidden="true" size={16} /> 학기 시간표 복제</button></div>
      {semester ? <>
        <form onSubmit={(event) => { event.preventDefault(); if (valid && !isPending) void save(() => onSave({ ...semester, name: name.trim(), startDate, excludedDates, memo })); }}>
          <fieldset disabled={isPending} className={styles.fields}>
            <div className={styles.row}>
              <label>학기 이름<input aria-label="시간표 제목" required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} /></label>
              <label>시작일<input type="date" required value={startDate} onChange={(event) => setStartDate(event.target.value)} /></label>
            </div>
            <SemesterDates startDate={startDate} excludedDates={excludedDates} onChange={setExcludedDates} />
            {excludedDates.some((date) => date < startDate) && <p role="alert">시작일보다 앞선 휴강일을 삭제해 주세요.</p>}
            <p className={styles.help}>시작일·휴강일을 바꾸면 정규수업 날짜도 조정됩니다. 출결이나 완료 기록이 있는 회차는 변경할 수 없습니다.</p>
            <label>메모<textarea maxLength={500} rows={2} value={memo} onChange={(event) => setMemo(event.target.value)} /></label>
          </fieldset>
          {error && <p role="alert">{error}</p>}
          <div className={styles.save}><button className="primary-button" disabled={isPending || !valid || !dirty} type="submit">{isPending ? "저장 중" : "학기 정보 저장"}</button></div>
        </form>
        <div className={styles.current}><div><strong>{isDefault ? "현재 운영 중인 학기" : "현재 학기로 전환"}</strong><p>모든 선생님의 홈과 시간표에 공통으로 적용됩니다. 이전 시간표는 계속 조회할 수 있습니다.</p></div>{canSetDefault && <button className="ghost-button" disabled={isPending || isDefault} onClick={() => confirmDiscard(() => { void save(() => onSetDefault(semester.id)); })} type="button">{isDefault ? "현재 기본 시간표" : "기본으로 설정"}</button>}</div>
        <PermanentDeleteButton input={{ target: "semester", id: semester.id }} name={semester.name} impact="빈 학기와 제외일·달력 설정을 삭제합니다. 반이나 다른 이력이 있거나 기본 학기이면 삭제할 수 없습니다." onDeleted={onClose} />
        {onDelete && <div className={styles.current}><div><strong>학기 삭제</strong><p>{isDefault ? "삭제하려면 먼저 다른 학기를 기본으로 설정해 주세요." : "이 학기를 시간표에서 제거합니다. 학생 정보·교안·기존 수업 기록은 보존됩니다."}</p></div><button className={`ghost-button ${styles.deleteButton}`} disabled={isPending || isDefault} onClick={() => confirmDiscard(onDelete)} type="button">학기 삭제</button></div>}
      </> : <p className={styles.help}>아직 등록된 학기가 없습니다. 새 학기를 만든 뒤 수업을 추가해 주세요.</p>}
    </div>
  </Modal>;
}
