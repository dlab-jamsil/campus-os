import { useEffect, useRef, useState } from "react";
import { AssessmentConflict, type Assessment, type StudentLearningAccess } from "../../entities/lesson/student-learning";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import { problem, verdict, when } from "./display";
import styles from "./AssessmentPanel.module.css";

type Props = { studentId: number; collectionId: number; access: StudentLearningAccess };
type Input = Parameters<StudentLearningAccess["assessment"]>[3];

export function AssessmentPanel({ studentId, collectionId, access }: Props) {
  const request = useRef<AbortController | null>(null);
  const [items, setItems] = useState<Assessment[]>();
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<Error | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const load = async (input?: Input) => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setBusy(!input ? "조회 중" : "level" in input ? "평가 저장 중" : "AI 제안 요청 중");
    setError(null);
    try {
      const results = await access.assessment(studentId, collectionId, controller.signal, input);
      if (!controller.signal.aborted) setItems(results);
    } catch (e) {
      if (!controller.signal.aborted) {
        if (e instanceof AssessmentConflict || (input && "level" in input)) setItems(undefined);
        setError(e as Error);
      }
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setBusy(undefined);
    }
  };
  return <details className={styles.panel} onToggle={event => {
    if (event.currentTarget.open && !items && !error) void load();
  }}>
    <summary>학습 목표별 평가{items && <small>확정 {items.filter(i => i.confirmedLevel).length} / {items.length}</small>}</summary>
    <AsyncStateNotice isLoading={!items && !!busy} isPending={false} error={error} onRetry={!items ? () => void load() : undefined} />
    {items && busy && <p role="status">{busy}</p>}
    {items?.length === 0 && <p>이 교안에 등록된 평가 기준이 없습니다.</p>}
    {items?.map(item => <Objective key={item.fingerprint} item={item} busy={!!busy} submit={load} />)}
  </details>;
}

function Objective({ item, busy, submit }: { item: Assessment; busy: boolean; submit: (input: Input) => Promise<void> }) {
  const [selected, select] = useState<number>();
  const [note, setNote] = useState("");
  const confirm = useConfirmation();
  const target = { objectiveKey: item.objectiveKey, fingerprint: item.fingerprint };
  const rating = (level: number) => item.rubric[level - 1].label;
  const solved = item.evidence.filter(e => e.status === "CORRECT" || e.status === "APPROVED");
  const retry = solved.filter(e => e.attempts > 1);
  const stuck = item.evidence.filter(e => ["INCORRECT", "REVISION", "ERROR"].includes(e.status)).sort((a, b) => b.attempts - a.attempts)[0];
  const save = async () => {
    if (!selected || !note.trim() || !await confirm({
      title: "평가를 확정할까요?", description: item.title + " 평가를 ‘" + rating(selected) + "’로 저장합니다. 근거가 바뀌기 전까지 수정할 수 없습니다.",
      confirmLabel: "확정하기", destructive: false,
    })) return;
    await submit({ ...target, level: selected, note: note.trim() });
  };
  return <details className={styles.objective}>
    <summary>{item.title}<small>{item.confirmedLevel ? "확정 · " + rating(item.confirmedLevel) : !item.evidence.length || item.suggestedLevel === 0 ? "미평가" : "검토 전"}</small></summary>
    {!item.evidence.length || !item.rubric.length ? <p>평가에 필요한 기준이나 풀이 기록이 부족합니다.</p> : <div className={styles.columns}>
      <div>
        <strong>풀이 근거</strong>
        {!!solved.length && <p>‘{solved[0].pageTitle}’에서 정답이나 검토 완료를 받았습니다. 총 {solved.length}문제를 해결했습니다.{retry.length > 0 && " 그중 " + retry.length + "문제는 여러 번 시도해 해결했습니다."}</p>}
        {stuck && <p>‘{stuck.pageTitle}’에 {stuck.attempts}회 제출했지만 아직 해결하지 못했습니다. {stuck.status === "ERROR" ? "실행 오류가 난 줄을 함께 확인해 보세요." : "마지막 풀이와 문제 조건을 함께 비교해 보세요."}</p>}
        <ul>{item.evidence.map((e, i) => <li key={i}>{e.chapterTitle} / {e.pageTitle}
          <small>{problem(e.kind)} · {verdict[e.status]} · {e.attempts}회 제출 · {when(e.submittedAt)}</small>
        </li>)}</ul>
      </div>
      {item.confirmedLevel ? <div role="status"><strong>교사 확정 · {rating(item.confirmedLevel)}</strong><p>{item.note}</p>{item.confirmedAt && <small>{when(item.confirmedAt)}</small>}</div>
        : <fieldset disabled={busy}>
          <legend>교사 평가</legend>
          {item.suggestedLevel === null
            ? <button type="button" className="ghost-button" onClick={() => void submit(target)}>AI 제안 받기</button>
            : <p role="status">{item.suggestedLevel === 0 ? "AI 미평가 · 근거가 충분하지 않습니다." : "AI 제안 · " + rating(item.suggestedLevel)}</p>}
          {item.rubric.map(r => <label key={r.level}>
            <input type="radio" name={item.fingerprint} checked={selected === r.level} onChange={() => select(r.level)} />
            <span>{r.label}<small>{r.descriptor}</small></span>
          </label>)}
          <label className={styles.note}>평가 근거
            <textarea rows={3} maxLength={500} value={note} onChange={event => setNote(event.target.value)} />
          </label>
          <button type="button" className="primary-button" disabled={!selected || !note.trim()} onClick={() => void save()}>평가 확정</button>
        </fieldset>}
    </div>}
  </details>;
}
