import { useState } from "react";
import type { CurriculumBatchInput, CurriculumNodeId, CurriculumPlacement, CurriculumPublished } from "../../entities/curriculum/models";
import { Modal } from "../../shared/ui/Modal";
import { isApiError } from "../../shared/api/api-error";
import { useCommandFeedback } from "../../shared/lib/command-feedback";
import styles from "./PlacementForm.module.css";

type Props = { studentName?: string | null; board: CurriculumPublished; placements: CurriculumPlacement[]; onSave: (items: CurriculumBatchInput) => Promise<CurriculumPlacement[]>; onReload: () => Promise<void>; onClose: () => void };
export function PlacementForm({ studentName, board, placements, onSave, onReload, onClose }: Props) {
  const initial = placements[0];
  const automatic = placements.some(p => p.enrolledNodeIds?.length);
  const inferred = initial.revision === 0 && initial.enrolledNodeIds?.length;
  const [current, setCurrent] = useState<CurriculumNodeId | "">(inferred ? "" : initial.currentNodeId ?? "");
  const [stage, setStage] = useState<string>(initial.currentStageIndex == null ? "" : String(initial.currentStageIndex));
  const [next, setNext] = useState<CurriculumNodeId | "">(inferred ? "" : initial.nextNodeId ?? "");
  const [completedEdits, setCompletedEdits] = useState<Partial<Record<CurriculumNodeId, boolean>>>({});
  const resolveCompleted = (p: CurriculumPlacement) => board.content.courses.map(c => c.id).filter(id => completedEdits[id] ?? p.completedNodeIds.includes(id));
  const completed = resolveCompleted(initial); const [completePrevious, setCompletePrevious] = useState(false);
  const [error, setError] = useState(""); const [conflict, setConflict] = useState(false); const [pending, setPending] = useState(false);
  const feedback = useCommandFeedback();
  const selected = board.content.courses.find(c => c.id === current);
  const nextIds = board.layout.arrows.filter(a => a.from === current).map(a => a.to);
  const save = async () => {
    setPending(true); setError("");
    try {
      await onSave(placements.map(p => ({ studentId: p.studentId, placement: { revision: p.revision, currentNodeId: current || null, currentStageIndex: stage === "" ? null : Number(stage), nextNodeId: next || null, completedNodeIds: [...new Set([...(placements.length === 1 ? resolveCompleted(p) : p.completedNodeIds), ...(completePrevious && p.currentNodeId ? [p.currentNodeId] : [])])].filter(id => id !== current && id !== next) } })));
      onClose();
    } catch (cause) {
      feedback?.handled(cause); const collided = isApiError(cause) && cause.status === 409; setConflict(collided);
      setError(collided ? "다른 선생님이 먼저 위치를 바꿨습니다. 입력은 유지됩니다. 최신 위치를 확인한 뒤 다시 저장해 주세요." : "배치를 저장하지 못했습니다. 입력을 확인하고 다시 시도해 주세요.");
    } finally { setPending(false); }
  };
  return <Modal title={studentName && placements.length === 1 ? `${studentName} 학생 배치` : `${placements.length}명 학생 배치`} onClose={onClose} dismissible={!pending}>
    <form className={styles.form} onSubmit={event => { event.preventDefault(); void save(); }}>
      <p>{automatic ? "수강 과정은 자동으로 표시됩니다. 직접 지정한 과정은 수업이 끝나도 남습니다." : "게시된 과정에 현재 위치와 다음 과정을 기록합니다. 기존 학습 이력은 보존됩니다."}</p>
      <label>현재 과정<select value={current} onChange={e => { setCurrent(e.target.value as CurriculumNodeId | ""); setStage(""); setNext(""); }}><option value="">{automatic ? "직접 지정 안 함" : "미배치"}</option>{board.content.courses.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
      <label>현재 단계<select value={stage} onChange={e => setStage(e.target.value)} disabled={!selected?.stages?.length}><option value="">단계 미지정</option>{selected?.stages?.map((s, index) => <option key={index} value={index}>{s.name}</option>)}</select></label>
      <label>다음 과정<select value={next} onChange={e => setNext(e.target.value as CurriculumNodeId | "")} disabled={!current}><option value="">다음 과정 미지정</option>{board.content.courses.filter(c => nextIds.includes(c.id)).map(c => <option key={c.id} value={c.id}>{c.title}</option>)}</select></label>
      <label className={styles.check}><input type="checkbox" checked={completePrevious} onChange={e => setCompletePrevious(e.target.checked)} /> 이전 현재 과정을 마침으로 기록</label>
      {placements.length === 1 && <fieldset><legend>마친 과정</legend>{board.content.courses.map(c => <label className={styles.check} key={c.id}><input type="checkbox" disabled={c.id === current || c.id === next} checked={completed.includes(c.id) && c.id !== current && c.id !== next} onChange={() => setCompletedEdits(edits => ({ ...edits, [c.id]: !completed.includes(c.id) }))} />{c.title}</label>)}</fieldset>}
      {placements.length > 1 && <p>각 학생의 마친 과정은 유지됩니다. 새 현재·다음 과정과 겹치는 항목만 제외됩니다.</p>}
      {error && <p role="alert">{error}</p>}
      {conflict && <button className="ghost-button" type="button" disabled={pending} onClick={() => { setPending(true); void onReload().then(() => { setConflict(false); setError("최신 위치를 불러왔습니다. 변경 내용을 확인한 뒤 저장해 주세요."); }).catch(() => setError("최신 위치를 불러오지 못했습니다. 다시 시도해 주세요.")).finally(() => setPending(false)); }}>최신 위치 확인</button>}
      <div className={styles.actions}><button className="ghost-button" type="button" disabled={pending} onClick={onClose}>취소</button><button className="primary-button" type="submit" disabled={pending || conflict}>{pending ? "저장 중" : "배치 저장"}</button></div>
    </form>
  </Modal>;
}
