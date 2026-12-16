import { Pencil } from "lucide-react";
import { IconButton } from "../../../shared/ui/IconButton";
import { useState } from "react";
import {
  studioMethods,
  type StudioMethod,
  type StudioTemplate,
  type WorkCard,
  type StudioTab,
} from "../../../entities/lesson/classroom-studio";
import { ProjectRun } from "./ProjectRun";
import { difficulty, levels } from "./project-levels";
import styles from "./Studio.module.css";
export function TemplateDetail({
  selected,
  category,
  staff,
  go,
  busy,
  owned,
  balance,
  start,
  purchase,
  units,
  onUnit,
  list,
  gallery,
  mine,
}: {
  selected: StudioTemplate;
  category: StudioMethod | "";
  staff: boolean;
  go: (d: { view: StudioTab; template?: string; edit?: string }) => void;
  busy: boolean;
  owned: boolean;
  balance: number;
  start: (m: StudioMethod) => void;
  purchase: () => void;
  units: Map<string, string>;
  onUnit: (id: string) => void;
  list: (cards: WorkCard[], tab: StudioTab) => React.ReactNode;
  gallery: WorkCard[];
  mine: WorkCard[];
}) {
  const [picked, setPicked] = useState<StudioMethod>();
  const def = selected.definition,
    methods = Object.keys(def.cats) as StudioMethod[];
  const m = picked && def.cats[picked] ? picked : category && def.cats[category] ? category : methods[0];
  const v = def.cats[m] ?? {};
  return (
    <article className={styles.work}>
      <div className={styles.row}>
        <button onClick={() => go({ view: "projects" })}>프로젝트 목록</button>
        {staff && selected.key !== "p-free" && (
          <IconButton label="교재 편집" onClick={() => go({ view: "projects", template: selected.key, edit: "1" })}><Pencil aria-hidden="true" size={18} /></IconButton>
        )}
      </div>
      <header>
        <small>
          {levels[difficulty(selected, m) - 1]} · {def.price}코인
        </small>
        <h1>{def.title}</h1>
        <p>{def.summary}</p>
      </header>
      <div className={styles.filters} aria-label="제작 방식">
        {methods.map((k) => (
          <button key={k} aria-pressed={k === m} onClick={() => setPicked(k)}>
            {studioMethods[k]}
          </button>
        ))}
      </div>
      {v.desc && <p>{v.desc}</p>}
      <div>
        {owned ? (
          <button className={styles.primary} disabled={busy} onClick={() => start(m)}>
            새 작품 시작
          </button>
        ) : (
          <>
            <button disabled={busy || balance < def.price} onClick={purchase}>
              {def.price}코인으로 열기
            </button>
            <p>
              보유 {balance}코인
              {def.unlockBy?.length
                ? " · 다음 챕터 학습 시 무료 " + def.unlockBy.map((id) => units.get(id)).join(", ")
                : ""}
            </p>
          </>
        )}
      </div>
      {def.scope && (
        <section>
          <h2>완성 기준</h2>
          <p>{def.scope}</p>
        </section>
      )}
      {!!def.features?.length && (
        <section>
          <h2>추천 기능</h2>
          <ul>
            {def.features.map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ul>
        </section>
      )}
      {(["required", "optional"] as const).map(
        (field, i) =>
          !!v[field]?.length && (
            <section key={field}>
              <h2>{i ? "선택 강의" : "필수 강의"}</h2>
              <div className={styles.actions}>
                {v[field]?.map((id, index) => (
                  <button key={id} onClick={() => onUnit(id)}>
                    {units.get(id) ?? `강의 ${index + 1} (제목 미확인)`}
                  </button>
                ))}
              </div>
            </section>
          ),
      )}
      {!!v.planned?.length && (
        <section>
          <h2>참고 기능 카드</h2>
          <ul>
            {v.planned.map((c, i) => (
              <li key={i}>{c.t}</li>
            ))}
          </ul>
        </section>
      )}
      {v.demo && (
        <details>
          <summary data-disclosure="">예제 코드와 실행</summary>
          <pre className={styles.code}>{v.demo}</pre>
          {!["ai", "streamlit"].includes(m) && <ProjectRun code={v.demo} />}
        </details>
      )}
      {gallery.some((w) => w.template === selected.key) && (
        <section>
          <h2>같은 프로젝트의 작품</h2>
          {list(
            gallery
              .filter((w) => w.template === selected.key)
              .sort(
                (a, b) =>
                  Number(def.examples?.includes(b.id) ?? false) -
                  Number(def.examples?.includes(a.id) ?? false),
              ),
            "gallery",
          )}
        </section>
      )}
      {mine.some((w) => w.template === selected.key) && (
        <section>
          <h2>내 작업 이어서 하기</h2>
          {list(
            mine.filter((w) => w.template === selected.key),
            "mine",
          )}
        </section>
      )}
    </article>
  );
}
