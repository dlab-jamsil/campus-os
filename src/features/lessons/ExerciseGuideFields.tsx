import type { ReactNode } from "react";
import styles from "./ClassroomActivityEditor.module.css";
import type { PageGuideEditor } from "./usePageGuideEditor";

export function ExerciseGuideFields({
  model,
  code,
  renderCode,
}: {
  model: PageGuideEditor;
  code: boolean;
  renderCode?: (value: string, onChange: (value: string) => void) => ReactNode;
}) {
  const field = code ? "sampleCode" : "explanation";
  const label = code ? "정답 코드" : "퀴즈 해설";
  if (!model.available) return <p>페이지를 먼저 저장하면 {label}을 작성할 수 있습니다.</p>;
  const sharing = model.guide && (
    <p className={styles.share}>학생은 이 페이지의 모든 문제를 제출한 뒤 해설을 볼 수 있어요.</p>
  );
  return (
    <section className={renderCode ? styles.solution : styles.guide} aria-label={label + " 설정"}>
      {model.guide && (
        <>
          {renderCode && sharing}
          {renderCode ? (
            renderCode(model.guide[field], (value) => model.setGuide({ ...model.guide!, [field]: value }))
          ) : (
            <label>
              {label}
              <textarea
                aria-label={label}
                rows={code ? 12 : 4}
                disabled={model.busy}
                value={model.guide[field]}
                onChange={(event) => model.setGuide({ ...model.guide!, [field]: event.target.value })}
              />
            </label>
          )}
          {!renderCode && sharing}
        </>
      )}
      {model.busy && <p role="status">해설을 불러오거나 저장하고 있습니다…</p>}
      {model.error && (
        <>
          <p role="alert">{model.error}</p>
          <button type="button" disabled={model.busy} onClick={() => void model.retry()}>
            저장된 해설 다시 읽기
          </button>
        </>
      )}
    </section>
  );
}
