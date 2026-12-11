import { useEffect, useRef, useState } from "react";
import { isApiError } from "../../shared/api/api-error";
import type { ScheduleClass } from "../../entities/schedule/api/schedule-repository";
import styles from "./ScheduleClassClosure.module.css";

export type ClassClosureImpact = { scheduleClass: ScheduleClass; remainingSessionCount: number; activeStudentCount: number };
export type ClassClosureCommands = {
  load: (classId: string) => Promise<ClassClosureImpact>;
  close: (input: Pick<ScheduleClass, "id" | "name" | "version">) => Promise<unknown>;
};

type State =
  | { step: "idle" }
  | { step: "loading"; notice?: string }
  | { step: "loadFailed"; message: string }
  | { step: "confirm"; impact: ClassClosureImpact; notice?: string; failure?: string }
  | { step: "closing"; impact: ClassClosureImpact };

const messageOf = (cause: unknown, fallback: string) => cause instanceof Error && cause.message ? cause.message : fallback;
const conflictNotice = "다른 사용자가 먼저 이 반을 바꿨습니다. 최신 정보로 다시 계산했으니 확인 후 진행해 주세요.";

/** 반 폐강: DELETE /v1/academic/classes/{id}. 남은 회차는 휴강이 되고 수강은 철회되며 지난 기록은 남는다. */
export function ScheduleClassClosure({ classId, commands, disabled, onClosed, onBusyChange }: {
  classId: string;
  commands: ClassClosureCommands;
  disabled: boolean;
  onClosed: () => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [state, setState] = useState<State>({ step: "idle" });
  const request = useRef(0);
  const heading = useRef<HTMLElement>(null);
  const busy = state.step === "loading" || state.step === "closing";
  useEffect(() => { onBusyChange?.(busy); }, [busy, onBusyChange]);
  useEffect(() => () => { request.current += 1; }, []);
  useEffect(() => { if (state.step === "confirm" && !state.failure) heading.current?.focus(); }, [state]);

  const load = (notice?: string) => {
    const current = ++request.current;
    setState({ step: "loading", notice });
    commands.load(classId).then(
      (impact) => { if (current === request.current) setState({ step: "confirm", impact, notice }); },
      (cause: unknown) => { if (current === request.current) setState({ step: "loadFailed", message: messageOf(cause, "폐강 영향을 확인하지 못했습니다.") }); },
    );
  };
  const close = (impact: ClassClosureImpact) => {
    const current = ++request.current;
    setState({ step: "closing", impact });
    commands.close(impact.scheduleClass).then(
      () => { if (current === request.current) onClosed(); },
      (cause: unknown) => {
        if (current !== request.current) return;
        if (isApiError(cause) && cause.status === 409) load(conflictNotice);
        else setState({ step: "confirm", impact, failure: messageOf(cause, "반을 폐강하지 못했습니다.") });
      },
    );
  };

  if (state.step === "idle") return <div className={styles.trigger}>
    <button className="danger-button" disabled={disabled} type="button" onClick={() => load()}>반 폐강</button>
  </div>;
  return <section className={styles.confirm} aria-label="반 폐강 확인" aria-busy={busy}
    onKeyDown={(event) => { if (event.key === "Escape" && !busy) { event.preventDefault(); event.stopPropagation(); request.current += 1; setState({ step: "idle" }); } }}>
    {state.step === "loading" && <p role="status">{state.notice ?? "폐강 영향을 확인하는 중…"}</p>}
    {state.step === "loadFailed" && <>
      <p role="alert" className={styles.failure}>{state.message}</p>
      <div className={styles.actions}>
        <button className="ghost-button" type="button" onClick={() => setState({ step: "idle" })}>돌아가기</button>
        <button className="ghost-button" type="button" onClick={() => load()}>다시 시도</button>
      </div>
    </>}
    {(state.step === "confirm" || state.step === "closing") && <>
      <strong ref={heading} tabIndex={-1}>{state.impact.scheduleClass.name} 반을 폐강할까요?</strong>
      {state.step === "confirm" && state.notice && <p role="status" className={styles.notice}>{state.notice}</p>}
      <ul>
        <li>남은 회차 <b>{state.impact.remainingSessionCount}회</b>를 휴강으로 바꿉니다.</li>
        <li>수강생 <b>{state.impact.activeStudentCount}명</b>의 수강을 철회합니다.</li>
        <li>지난 출결·수업 기록은 그대로 남습니다.</li>
      </ul>
      {state.step === "confirm" && state.failure && <p role="alert" className={styles.failure}>{state.failure}</p>}
      <div className={styles.actions}>
        <button className="ghost-button" disabled={state.step === "closing"} type="button" onClick={() => setState({ step: "idle" })}>돌아가기</button>
        <button className={styles.closeButton} disabled={state.step === "closing"} type="button" onClick={() => close(state.impact)}>
          {state.step === "closing" ? "폐강하는 중" : state.step === "confirm" && state.failure ? "다시 시도" : "반 폐강"}
        </button>
      </div>
    </>}
  </section>;
}
