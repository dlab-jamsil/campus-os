import { certificationDates, withCertificationStatus } from "../../entities/student/certification-dates";
import { getKoreaDateTimeParts } from "../../shared/lib/korea-date";
import { BadgePlus } from "lucide-react";
import { Award, Pencil, Plus } from "lucide-react";
import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import { useEffect, useMemo, useState } from "react";
import type { CertificationMaster, StudentCertification } from "../../entities/student/api/student-certification-mapper";
import type { CertificationStatusDto } from "../../entities/student/api/student-certification-dto";
import type { StudentCertificationInput } from "../../entities/student/api/student-certification-repository";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { Modal } from "../../shared/ui/Modal";
import { IconButton } from "../../shared/ui/IconButton";
import styles from "./StudentCertificationPanel.module.css";

type Props = {
  canManage: boolean;
  records: StudentCertification[];
  masters: CertificationMaster[];
  error: Error | null;
  isLoading: boolean;
  isPending: boolean;
  onRetry: () => void;
  onCreate: (input: StudentCertificationInput) => Promise<void>;
  onUpdate: (input: { recordId: string; version: number; input: Omit<StudentCertificationInput, "certificationId"> }) => Promise<void>;
  onDelete: (input: { recordId: string; version: number }) => Promise<void>;
};

type Draft = StudentCertificationInput & { recordId: string | null; version: number };
const emptyDraft = (): Draft => ({ recordId: null, version: 0, certificationId: "", status: "PREPARING", targetDate: getKoreaDateTimeParts().date, acquiredAt: null, memo: null });
const statusOptions: { value: CertificationStatusDto; label: string }[] = [
  { value: "PLANNED", label: "응시 예정" }, { value: "PREPARING", label: "준비 중" }, { value: "APPLIED", label: "신청 완료" }, { value: "ACQUIRED", label: "취득" },
];

const dateLabel = (record: StudentCertification) => {
  if (record.status === "ACQUIRED") return record.acquiredAt ? `취득일 ${record.acquiredAt}` : "취득일 미등록";
  if (record.status !== "PREPARING") return "";
  return record.targetDate ? `목표일 ${record.targetDate}` : "목표일 미등록";
};

export function StudentCertificationPanel({ canManage, records, masters, error, isLoading, isPending, onRetry, onCreate, onUpdate, onDelete }: Props) {
  const feedback = useActionFeedback();
  const confirm = useConfirmation();
  const [draft, setDraft] = useState<Draft | null>(null);
  const activeMasters = masters.filter((master) => master.active);
  const selectableMasters = useMemo(() => activeMasters.filter((master) => !records.some((record) => record.certificationId === master.id)), [activeMasters, records]);
  useEffect(() => {
    if (draft?.recordId === null && draft.certificationId && !selectableMasters.some((master) => master.id === draft.certificationId)) setDraft(null);
  }, [draft, selectableMasters]);

  const edit = (record: StudentCertification) => setDraft({
    recordId: record.id, version: record.version, certificationId: record.certificationId, status: record.status,
    targetDate: record.targetDate, acquiredAt: record.acquiredAt, memo: record.memo,
  });
  const valid = Boolean(draft?.certificationId) && (draft?.status !== "ACQUIRED" || Boolean(draft.acquiredAt));
  const save = async () => {
    if (!draft || !valid) return;
    const input = { status: draft.status, ...certificationDates(draft, records.find(item => item.id === draft.recordId)?.targetDate), memo: draft.memo };
    if (draft.recordId) await onUpdate({ recordId: draft.recordId, version: draft.version, input });
    else await onCreate({ ...input, certificationId: draft.certificationId });
    setDraft(null);
  };

  return <article className={`section-panel ${styles.panel}`}>
    <div className={styles.heading}>
      <div><h3>자격증</h3></div>
      {canManage && <div className={styles.headingActions}><IconButton label="자격증 추가" tone="primary" disabled={selectableMasters.length === 0} onClick={() => { feedback.clear(); setDraft(emptyDraft()); }} type="button"><BadgePlus aria-hidden="true" size={17} /></IconButton></div>}
    </div>
    <AsyncStateNotice error={error} isLoading={isLoading} isPending={isPending} onRetry={onRetry} />
    {!isLoading && records.length === 0 && <div className="empty-state">등록된 자격증 이력이 없습니다.</div>}
    <div className={styles.records}>
      {records.map((record) => <div className={styles.record} key={record.id}>
        <span className={styles.icon}><Award size={18} /></span><div><strong>{record.name}</strong><span>{[record.statusLabel, dateLabel(record)].filter(Boolean).join(" · ")}</span>{record.memo && canManage && <p>{record.memo}</p>}</div>
        {canManage && <IconButton label={`${record.name} 이력 수정`} onClick={() => edit(record)}><Pencil aria-hidden="true" size={16} /></IconButton>}
      </div>)}
    </div>
    {draft && <Modal className={styles.modal} dismissible={!isPending} eyebrow="학생 자격증" onClose={() => setDraft(null)} title={draft.recordId ? "자격증 이력 수정" : "자격증 이력 추가"}>
      <p className={styles.modalDescription}>학생이 준비 중이거나 취득한 자격증과 일정을 기록합니다.</p>
      <div className={styles.formGrid}>
        <label><span>자격증</span><select disabled={Boolean(draft.recordId)} value={draft.certificationId} onChange={(event) => setDraft({ ...draft, certificationId: event.target.value })}><option value="">선택해 주세요</option>{(draft.recordId ? masters : selectableMasters).map((master) => <option key={master.id} value={master.id}>{master.name}{master.active ? "" : " · 보관됨"}</option>)}</select></label>
        <label><span>상태</span><select value={draft.status} onChange={(event) => { const status = event.target.value as CertificationStatusDto; setDraft(withCertificationStatus(draft, status)); }}>{statusOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
        {draft.status === "PREPARING" && <label><span>목표일</span><input type="date" value={draft.targetDate ?? ""} onChange={(event) => setDraft({ ...draft, targetDate: event.target.value || null })} /></label>}
        {draft.status === "ACQUIRED" && <label><span>취득일</span><input aria-required="true" type="date" value={draft.acquiredAt ?? ""} onChange={(event) => setDraft({ ...draft, acquiredAt: event.target.value || null })} /></label>}
        <label className={styles.wide}><span>내부 메모</span><textarea rows={2} value={draft.memo ?? ""} onChange={(event) => setDraft({ ...draft, memo: event.target.value || null })} /></label>
      </div>
      {feedback.notice}<div className={styles.editorActions}>{draft.recordId && <button className="ghost-button" disabled={isPending} onClick={async () => { if (await confirm({ title: "자격증 이력을 삭제할까요?", description: "이 학생의 자격증 이력만 삭제됩니다.", confirmLabel: "이력 삭제" })) void feedback.run(() => onDelete({ recordId: draft.recordId!, version: draft.version }).then(() => setDraft(null))); }} type="button">이력 삭제</button>}<span /><button className="ghost-button" onClick={() => { feedback.clear(); setDraft(null); }} type="button">취소</button><button className="primary-button" disabled={!valid || isPending} onClick={() => void feedback.run(save)} type="button">저장</button></div>
    </Modal>}
  </article>;
}
