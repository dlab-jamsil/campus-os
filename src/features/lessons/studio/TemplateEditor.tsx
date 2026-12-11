import { useState } from "react";
import {
  type StudioTemplate,
  type TemplateDefinition,
  type StudioMethod,
  type Variant,
  studioMethods,
} from "../../../entities/lesson/classroom-studio";
import styles from "./Studio.module.css";

export function TemplateEditor({
  initial,
  units,
  chapters,
  save,
  cancel,
}: {
  initial?: StudioTemplate;
  units: Map<string, string>;
  chapters: Set<string>;
  save: (value: TemplateDefinition) => Promise<void>;
  cancel: () => void;
}) {
  const [draft, setDraft] = useState<TemplateDefinition>(
    initial?.definition ?? { title: "", price: 0, base: 1, cats: { terminal: {} } },
  );
  const [method, setMethod] = useState<StudioMethod>(Object.keys(draft.cats)[0] as StudioMethod);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const cat = draft.cats[method] ?? {};
  const patch = (p: Partial<TemplateDefinition>) => setDraft((d) => ({ ...d, ...p }));
  const variant = (p: Partial<Variant>) =>
    setDraft((d) => ({ ...d, cats: { ...d.cats, [method]: { ...d.cats[method], ...p } } }));
  return (
    <form
      className={styles.form}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        try {
          await save(draft);
        } catch (e) {
          setError(e instanceof Error ? e.message : "저장 실패");
        } finally {
          setBusy(false);
        }
      }}
    >
      <h1>프로젝트 교재 편집</h1>
      <label>
        프로젝트 이름
        <input
          required
          maxLength={150}
          value={draft.title}
          onChange={(e) => patch({ title: e.target.value })}
        />
      </label>
      <label>
        소개
        <textarea value={draft.summary ?? ""} onChange={(e) => patch({ summary: e.target.value })} />
      </label>
      <div className={styles.columns}>
        <label>
          가격 (코인)
          <input
            type="number"
            min="0"
            max="100000"
            required
            value={draft.price}
            onChange={(e) => patch({ price: Number(e.target.value) })}
          />
        </label>
        <label>
          기본 난이도
          <select value={draft.base ?? 1} onChange={(e) => patch({ base: Number(e.target.value) })}>
            {[1, 2, 3].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
      </div>
      <label>
        완성 기준
        <textarea value={draft.scope ?? ""} onChange={(e) => patch({ scope: e.target.value })} />
      </label>
      <label>
        추천 기능 (줄마다 하나)
        <textarea
          value={(draft.features ?? []).join("\n")}
          onChange={(e) => patch({ features: e.target.value.split("\n") })}
        />
      </label>
      <label>
        무료 해제에 필요한 챕터
        <select
          multiple
          value={draft.unlockBy ?? []}
          onChange={(e) =>
            patch({
              unlockBy: Array.from(e.target.selectedOptions, (o) => o.value),
              unlockUnits: undefined,
            })
          }
        >
          {[...chapters].map((id) => (
            <option value={id} key={id}>
              {units.get(id)}
            </option>
          ))}
        </select>
      </label>
      <label>
        제작 방식
        <select value={method} onChange={(e) => setMethod(e.target.value as StudioMethod)}>
          {Object.entries(studioMethods).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <label>
        <span>
          <input
            type="checkbox"
            checked={Boolean(draft.cats[method])}
            onChange={(e) => {
              const cats = { ...draft.cats };
              if (e.target.checked) cats[method] = {};
              else delete cats[method];
              patch({ cats });
            }}
          />{" "}
          이 방식 사용
        </span>
      </label>
      {draft.cats[method] && (
        <>
          <label>
            방식 설명
            <textarea value={cat.desc ?? ""} onChange={(e) => variant({ desc: e.target.value })} />
          </label>
          {(["required", "optional"] as const).map((k, i) => (
            <label key={k}>
              {i ? "선택 강의" : "필수 강의"}
              <select
                multiple
                value={cat[k] ?? []}
                onChange={(e) => variant({ [k]: Array.from(e.target.selectedOptions, (o) => o.value) })}
              >
                {[...units].map(([id, v]) => (
                  <option key={id} value={id}>
                    {v}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <label>
            참고 기능 카드 (줄마다 하나)
            <textarea
              value={(cat.planned ?? []).map((card) => card.t).join("\n")}
              onChange={(e) =>
                variant({
                  planned: e.target.value
                    .split("\n")
                    .filter(Boolean)
                    .map((t) => ({ k: "feature", t })),
                })
              }
            />
          </label>
          <label>
            시작 코드
            <textarea
              rows={5}
              value={cat.starter ?? ""}
              onChange={(e) => variant({ starter: e.target.value })}
            />
          </label>
          <label>
            예제 코드
            <textarea
              rows={6}
              value={cat.demo ?? ""}
              onChange={(e) => variant({ demo: e.target.value })}
            />
          </label>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <div className={styles.actions}>
        <button
          type="submit"
          className={styles.primary}
          disabled={busy || !Object.keys(draft.cats).length}
        >
          교재 저장
        </button>
        <button type="button" onClick={cancel}>
          취소
        </button>
      </div>
    </form>
  );
}
