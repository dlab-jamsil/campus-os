import { useState } from "react";
import type { CurriculumBoard, CurriculumNodeId } from "../../entities/curriculum/models";
import type { CurriculumWorkspace } from "../../entities/curriculum/workspace";
import { isApiError } from "../../shared/api/api-error";
import styles from "./LevelUpCondition.module.css";

type Props = { board: CurriculumBoard; nodeId: CurriculumNodeId; workspace: CurriculumWorkspace };
export function LevelUpConditionEditor({ board, nodeId, workspace: w }: Props) {
  const query = w.conditionsQuery;
  const condition = query.data?.find(c => c.nodeId === nodeId);
  if (query.isLoading) return <p role="status">레벨업 조건을 불러오는 중입니다.</p>;
  if (query.error) return <div role="alert"><p>레벨업 조건을 불러오지 못했습니다.</p><button type="button" className="ghost-button" onClick={query.retry}>조건 다시 불러오기</button></div>;
  return <ConditionForm key={`${nodeId}:${condition?.version ?? "new"}`} board={board} nodeId={nodeId} workspace={w} />;
}
function ConditionForm({ board, nodeId, workspace: w }: Props) {
  const saved = w.conditionsQuery.data?.find(c => c.nodeId === nodeId);
  const [next, setNext] = useState<CurriculumNodeId | "">(saved?.nextNodeId ?? "");
  const [description, setDescription] = useState(saved?.description ?? "");
  const [lessons, setLessons] = useState(saved?.minCompletedLessonCount?.toString() ?? "");
  const [score, setScore] = useState(saved?.minDiagnosticScorePercent?.toString() ?? "");
  const [message, setMessage] = useState(""); const [conflict, setConflict] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const pending = w.commands.saveCondition.isPending || w.commands.deleteCondition.isPending;
  const fail = (cause: unknown) => {
    const collision = isApiError(cause) && cause.status === 409;
    setConflict(collision);
    setMessage(collision ? "다른 변경이 먼저 저장되었습니다. 입력은 유지됩니다. 최신 조건을 확인한 뒤 다시 편집해 주세요." : "조건을 저장하지 못했습니다. 권한과 연결을 확인한 뒤 다시 시도해 주세요.");
  };
  return <section className={styles.editor} aria-label="레벨업 조건 관리"><h3>레벨업 조건 관리</h3><p>저장하면 학생의 학습 위치에 바로 반영됩니다. 과정 초안 게시와 별도로 관리합니다.</p>
    <form onSubmit={async event => { event.preventDefault(); if (pending || conflict || !description.trim()) return; setMessage(""); try {
      await w.commands.saveCondition.execute({ nodeId, nextNodeId: next || null, description: description.trim(), minCompletedLessonCount: lessons === "" ? null : Number(lessons), minDiagnosticScorePercent: score === "" ? null : Number(score), ...(saved ? { version: saved.version } : {}) });
      setMessage("레벨업 조건을 저장했습니다.");
    } catch (cause) { fail(cause); } }}>
      <fieldset disabled={pending || conflict}><label>다음 과정<select value={next} onChange={e => setNext(e.target.value as CurriculumNodeId | "")}><option value="">미지정</option>{board.layout.arrows.filter(a => a.from === nodeId).map(a => <option key={a.to} value={a.to}>{board.content.courses.find(c => c.id === a.to)?.title}</option>)}</select></label>
      <label>조건 설명<textarea required maxLength={500} rows={3} value={description} onChange={e => setDescription(e.target.value)} /></label>
      <div className={styles.criteria}><label>완료 교안 수 (선택)<input type="number" min={1} max={100} step={1} value={lessons} onChange={e => setLessons(e.target.value)} /></label><label>진단 최소 점수 % (선택)<input type="number" min={0} max={100} step={1} value={score} onChange={e => setScore(e.target.value)} /></label></div>
      <small>빈 기준은 적용하지 않습니다. 점수는 확정된 진단의 최고 백분율입니다.</small>
      <div className={styles.actions}><button className="primary-button" type="submit">{pending ? "저장 중" : "조건 저장"}</button>{saved && <button className="ghost-button" type="button" onClick={() => setDeleting(true)}>조건 삭제</button>}</div></fieldset>
    </form>
    {deleting && <div className={styles.confirm}><p>이 과정의 레벨업 조건을 삭제할까요?</p><button className="ghost-button" type="button" disabled={pending || conflict} onClick={async () => { if (!saved) return; try { await w.commands.deleteCondition.execute(saved); setDeleting(false); } catch (cause) { fail(cause); } }}>삭제 확인</button><button className="ghost-button" type="button" disabled={pending} onClick={() => setDeleting(false)}>취소</button></div>}
    {message && <p role={conflict ? "alert" : "status"}>{message}</p>}
    {conflict && <button className="ghost-button" type="button" onClick={w.conditionsQuery.retry}>입력 버리고 최신 조건 불러오기</button>}
  </section>;
}
