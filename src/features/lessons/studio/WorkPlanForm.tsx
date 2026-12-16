import type { WorkPlan } from "../../../entities/lesson/classroom-studio";
import { downloadPlan, planFields } from "./plan-download";
import styles from "./Studio.module.css";
export function WorkPlanForm({
  draft,
  shown,
  editable,
  change,
  lessons,
}: {
  draft: WorkPlan;
  shown: Partial<WorkPlan>;
  editable: boolean;
  change: (patch: Partial<WorkPlan>) => void;
  lessons: string[];
}) {
  return (
    <div className={styles.form}>
      {editable ? (
        <>
          <label>
            작품 이름
            <input
              maxLength={150}
              value={draft.title}
              onChange={(e) => change({ title: e.target.value })}
            />
          </label>
          <label>
            프로젝트 설명
            <textarea
              rows={3}
              value={draft.desc ?? ""}
              onChange={(e) => change({ desc: e.target.value })}
            />
          </label>
        </>
      ) : (
        <p>{shown.desc}</p>
      )}
      <h2>기능 목록</h2>
      {(shown.features ?? []).map((feature, i) => (
        <div key={feature.id} className={styles.feature}>
          <span>{i + 1}</span>
          <input
            type="checkbox"
            aria-label={i + 1 + "번 기능 완료"}
            disabled={!editable}
            checked={feature.done}
            onChange={(e) =>
              change({
                features: draft.features.map((f) =>
                  f.id === feature.id ? { ...f, done: e.target.checked } : f,
                ),
              })
            }
          />
          {editable ? (
            <>
              <input
                aria-label={i + 1 + "번 기능 내용"}
                maxLength={1500}
                value={feature.text}
                onChange={(e) =>
                  change({
                    features: draft.features.map((f) =>
                      f.id === feature.id ? { ...f, text: e.target.value } : f,
                    ),
                  })
                }
              />
              <button
                type="button"
                aria-label={i + 1 + "번 기능 삭제"}
                onClick={() => change({ features: draft.features.filter((f) => f.id !== feature.id) })}
              >
                삭제
              </button>
            </>
          ) : (
            <span>{feature.text}</span>
          )}
        </div>
      ))}
      {editable && (
        <button
          type="button"
          onClick={() =>
            change({
              features: [...draft.features, { id: crypto.randomUUID(), text: "", done: false }],
            })
          }
        >
          기능 추가
        </button>
      )}
      <details>
        <summary data-disclosure="">심화 문항</summary>
        <div className={styles.form}>
          {Object.entries(planFields)
            .filter(([field]) => field !== "desc")
            .map(([key, label]) => (
              <label key={key}>
                {label}
                {editable ? (
                  <textarea
                    value={draft[key as keyof typeof planFields] ?? ""}
                    onChange={(e) => change({ [key]: e.target.value })}
                  />
                ) : (
                  <span>{shown[key as keyof typeof planFields] || "미작성"}</span>
                )}
              </label>
            ))}
        </div>
      </details>
      {shown.sketch && <img src={shown.sketch} alt="작품 화면 스케치" />}
      {editable && (
        <div className={styles.actions}>
          {(["doc", "ai", "png"] as const).map((f) => (
            <button
              key={f}
              disabled={f === "png" && !draft.sketch}
              onClick={() => downloadPlan(draft, f, lessons)}
            >
              {f === "doc"
                ? "기획서 다운로드"
                : f === "ai"
                  ? "AI용 기획서 다운로드"
                  : "스케치 PNG 다운로드"}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
