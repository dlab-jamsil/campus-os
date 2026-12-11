import { useState } from "react";
import type { WorkPlan, WorkFeedback } from "../../../entities/lesson/classroom-studio";
import styles from "./Studio.module.css";
type Props = {
  plan: WorkPlan;
  feedback: WorkFeedback | null;
  staff: boolean;
  editable: boolean;
  busy: boolean;
  units: Map<string, string>;
  related: React.ReactNode;
  change: (p: Partial<WorkPlan>) => void;
  save: (f: WorkFeedback) => Promise<void>;
};
export function WorkFeedbackPanel({
  plan,
  feedback,
  staff,
  editable,
  busy,
  units,
  related,
  change,
  save,
}: Props) {
  const [request, setRequest] = useState("");
  const [response, setResponse] = useState<WorkFeedback>(feedback ?? {});
  const questions = plan.requests ?? [];
  return (
    <section className={styles.form}>
      <h2>연결된 강의</h2>
      <div className={styles.actions}>{related}</div>
      <h2>강사에게 요청</h2>
      {editable && (
        <div className={styles.form}>
          <label>
            궁금한 기능이나 막힌 부분
            <textarea value={request} maxLength={2000} onChange={(e) => setRequest(e.target.value)} />
          </label>
          <button
            type="button"
            disabled={!request.trim() || questions.length >= 80}
            onClick={() => {
              change({ requests: [...questions, { id: crypto.randomUUID(), text: request.trim() }] });
              setRequest("");
            }}
          >
            요청 추가
          </button>
        </div>
      )}
      {plan.request && <p>{plan.request}</p>}
      {!questions.length && !plan.request && <p>등록된 요청이 없습니다.</p>}
      {questions.map((q, i) => (
        <article key={q.id}>
          <strong>
            {i + 1}. {q.text}
          </strong>
          {staff ? (
            <label>
              요청 {i + 1} 답변
              <textarea
                maxLength={2000}
                value={response.replies?.[q.id] ?? ""}
                onChange={(e) =>
                  setResponse({ ...response, replies: { ...response.replies, [q.id]: e.target.value } })
                }
              />
            </label>
          ) : (
            <p>{feedback?.replies?.[q.id] ?? "답변을 기다리고 있어요."}</p>
          )}
        </article>
      ))}
      {staff ? (
        <>
          <label>
            강사 피드백
            <textarea
              value={response.note ?? ""}
              onChange={(e) => setResponse({ ...response, note: e.target.value })}
            />
          </label>
          {(["required", "optional"] as const).map((k, i) => (
            <label key={k}>
              {i ? "선택" : "필수"} 추천 강의
              <select
                multiple
                value={response[k] ?? []}
                onChange={(e) =>
                  setResponse({ ...response, [k]: Array.from(e.target.selectedOptions, (o) => o.value) })
                }
              >
                {[...units].map(([id, title]) => (
                  <option key={id} value={id}>
                    {title}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <button disabled={busy} onClick={() => void save(response)}>
            피드백 저장
          </button>
        </>
      ) : (
        <p>강사 피드백 · {feedback?.note ?? "아직 받은 피드백이 없습니다."}</p>
      )}
    </section>
  );
}
