import { useState } from "react";
import { Pencil, Plus, Trophy } from "lucide-react";
import { contestResultLabels, contestResults, type ContestResult, type StudentContestRecord, type StudentContestRecordInput } from "../../entities/student/api/student-contest-record-repository";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { IconButton } from "../../shared/ui/IconButton";
import { Modal } from "../../shared/ui/Modal";
import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import styles from "./StudentContestRecordPanel.module.css";

type ContestOption = { id: string; name: string; organizer: string };
type Props = {
  canManage: boolean;
  records: StudentContestRecord[];
  contests: ContestOption[];
  error: Error | null;
  isLoading: boolean;
  isPending: boolean;
  onRetry: () => void;
  onCreate: (input: StudentContestRecordInput) => Promise<void>;
  onUpdate: (input: { recordId: string; version: number; input: StudentContestRecordInput }) => Promise<void>;
  onDelete: (input: { recordId: string; version: number }) => Promise<void>;
};

const FREE_TEXT = "__free__";
type Draft = StudentContestRecordInput & { recordId: string | null; version: number; source: string };
const today = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
const emptyDraft = (contests: ContestOption[]): Draft => ({
  recordId: null, version: 0, source: contests.length ? "" : FREE_TEXT, contestId: null, contestName: "",
  participatedOn: today(), division: null, result: "PARTICIPATED", award: null, memo: null,
});

export function StudentContestRecordPanel({ canManage, records, contests, error, isLoading, isPending, onRetry, onCreate, onUpdate, onDelete }: Props) {
  const feedback = useActionFeedback();
  const confirm = useConfirmation();
  const [draft, setDraft] = useState<Draft | null>(null);
  const edit = (record: StudentContestRecord) => setDraft({
    recordId: record.id, version: record.version,
    source: record.contestId && contests.some((contest) => contest.id === record.contestId) ? record.contestId : FREE_TEXT,
    contestId: record.contestId, contestName: record.contestName, participatedOn: record.participatedOn,
    division: record.division, result: record.result, award: record.award, memo: record.memo,
  });
  const linked = draft && draft.source !== FREE_TEXT && draft.source !== "";
  const nameReady = Boolean(linked || draft?.contestName?.trim());
  const valid = Boolean(draft && nameReady && draft.participatedOn && (draft.result !== "AWARDED" || draft.award?.trim()));
  const save = async () => {
    if (!draft || !valid) return;
    const input: StudentContestRecordInput = {
      contestId: linked ? draft.source : null, contestName: linked ? null : draft.contestName?.trim() || null,
      participatedOn: draft.participatedOn, division: draft.division?.trim() || null, result: draft.result,
      award: draft.award?.trim() || null, memo: draft.memo?.trim() || null,
    };
    if (draft.recordId) await onUpdate({ recordId: draft.recordId, version: draft.version, input });
    else await onCreate(input);
    setDraft(null);
  };

  return <article aria-labelledby="student-contest-records-title" className={`section-panel ${styles.panel}`}>
    <div className={styles.heading}>
      <div><h3 id="student-contest-records-title">대회 기록</h3><span>참가한 대회와 수상 이력을 남깁니다.</span></div>
      {canManage && <button className="primary-button" onClick={() => { feedback.clear(); setDraft(emptyDraft(contests)); }} type="button"><Plus aria-hidden="true" size={15} /> 대회 기록 추가</button>}
    </div>
    <AsyncStateNotice error={error} isLoading={isLoading} isPending={isPending} />
    {error && <button className="ghost-button" onClick={onRetry} type="button">다시 불러오기</button>}
    {!isLoading && !error && records.length === 0 && <div className="empty-state">등록된 대회 기록이 없습니다.</div>}
    <ul className={styles.records}>
      {records.map((record) => <li className={styles.record} data-result={record.result} key={record.id}>
        <span aria-hidden="true" className={styles.icon}><Trophy size={18} /></span>
        <div>
          <strong>{record.contestName}</strong>
          <span>{record.participatedOn}{record.division ? ` · ${record.division}` : ""} · {record.resultLabel}{record.award ? ` · ${record.award}` : ""}</span>
          {record.memo && canManage && <p>{record.memo}</p>}
        </div>
        {canManage && <IconButton label={`${record.contestName} 기록 수정`} onClick={() => edit(record)}><Pencil aria-hidden="true" size={16} /></IconButton>}
      </li>)}
    </ul>
    {draft && <Modal className={styles.modal} dismissible={!isPending} eyebrow="학생 대회 기록" onClose={() => setDraft(null)} title={draft.recordId ? "대회 기록 수정" : "대회 기록 추가"}>
      <div className={styles.formGrid}>
        <label className={styles.wide}><span>대회</span>
          <select aria-label="대회" value={draft.source} onChange={(event) => setDraft({ ...draft, source: event.target.value })}>
            <option value="" disabled>선택해 주세요</option>
            {contests.map((contest) => <option key={contest.id} value={contest.id}>{contest.name} · {contest.organizer}</option>)}
            <option value={FREE_TEXT}>목록에 없는 대회 직접 입력</option>
          </select>
        </label>
        {draft.source === FREE_TEXT && <label className={styles.wide}><span>대회명</span><input aria-required="true" maxLength={150} value={draft.contestName ?? ""} onChange={(event) => setDraft({ ...draft, contestName: event.target.value })} /></label>}
        <label><span>참가일</span><input aria-required="true" type="date" value={draft.participatedOn} onChange={(event) => setDraft({ ...draft, participatedOn: event.target.value })} /></label>
        <label><span>부문·종목</span><input maxLength={100} placeholder="예: 초등부 알고리즘" value={draft.division ?? ""} onChange={(event) => setDraft({ ...draft, division: event.target.value })} /></label>
        <label><span>결과</span>
          <select aria-label="결과" value={draft.result} onChange={(event) => setDraft({ ...draft, result: event.target.value as ContestResult })}>
            {contestResults.map((result) => <option key={result} value={result}>{contestResultLabels[result]}</option>)}
          </select>
        </label>
        <label><span>{draft.result === "AWARDED" ? "수상명 (필수)" : "수상명"}</span><input aria-required={draft.result === "AWARDED"} maxLength={100} placeholder="예: 금상" value={draft.award ?? ""} onChange={(event) => setDraft({ ...draft, award: event.target.value })} /></label>
        <label className={styles.wide}><span>내부 메모</span><textarea maxLength={500} rows={2} value={draft.memo ?? ""} onChange={(event) => setDraft({ ...draft, memo: event.target.value })} /></label>
      </div>
      {feedback.notice}
      <div className={styles.actions}>
        {draft.recordId && <button className="ghost-button" disabled={isPending} onClick={async () => { if (await confirm({ title: "대회 기록을 삭제할까요?", description: "이 학생의 대회 기록만 삭제됩니다. 삭제 이력은 남습니다.", confirmLabel: "기록 삭제" })) void feedback.run(() => onDelete({ recordId: draft.recordId!, version: draft.version }).then(() => setDraft(null))); }} type="button">기록 삭제</button>}
        <span />
        <button className="ghost-button" onClick={() => { feedback.clear(); setDraft(null); }} type="button">취소</button>
        <button className="primary-button" disabled={!valid || isPending} onClick={() => void feedback.run(save)} type="button">저장</button>
      </div>
    </Modal>}
  </article>;
}
