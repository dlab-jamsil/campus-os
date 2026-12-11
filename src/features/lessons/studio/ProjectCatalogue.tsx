import { useState } from "react";
import { ProjectBadge } from "./ProjectBadge";
import { CircleDollarSign } from "lucide-react";
import {
  studioMethods,
  type StudioMethod,
  type StudioTemplate,
  type StudioTab,
} from "../../../entities/lesson/classroom-studio";
import { levels, difficulty } from "./project-levels";
import styles from "./Studio.module.css";
export function ProjectCatalogue({
  sorted,
  staff,
  category,
  setCategory,
  go,
  balance,
}: {
  sorted: StudioTemplate[];
  staff: boolean;
  category: StudioMethod | "";
  setCategory: (v: StudioMethod | "") => void;
  go: (d: { view: StudioTab; template?: string; edit?: string }) => void;
  balance: number;
}) {
  const [search, setSearch] = useState("");
  const [level, setLevel] = useState("");
  const filtered = sorted.filter(
    (t) =>
      t.definition.title.includes(search.trim()) &&
      Object.keys(t.definition.cats).some(
        (m) =>
          (!category || category === m) &&
          (!level || difficulty(t, m as StudioMethod) === Number(level)),
      ),
  );
  return (
    <>
      <div className={styles.row}>
        <h1>프로젝트</h1>
        <span>
          <CircleDollarSign size={16} /> {balance}코인
        </span>
        {staff && (
          <button onClick={() => go({ view: "projects", edit: "1" })}>프로젝트 교재 추가</button>
        )}
      </div>
      <div className={styles.filters}>
        <input
          type="search"
          aria-label="프로젝트 검색"
          placeholder="프로젝트 검색"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          aria-label="방식 필터"
          value={category}
          onChange={(e) => setCategory(e.target.value as StudioMethod | "")}
        >
          <option value="">모든 방식</option>
          {Object.entries(studioMethods).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select aria-label="난이도 필터" value={level} onChange={(e) => setLevel(e.target.value)}>
          <option value="">모든 난이도</option>
          {levels.map((v, i) => (
            <option key={v} value={i + 1}>
              {v}
            </option>
          ))}
        </select>
      </div>
      <div className={styles.catalogue}>
        {filtered.map((t) => (
          <button
            className={styles.cover}
            key={t.key}
            onClick={() => {
              go({ view: "projects", template: t.key });
            }}
          >
            <ProjectBadge badge={t.definition.badge} size={32}/>
            <strong>{t.definition.title}</strong>
            <small>
              {Object.keys(t.definition.cats)
                .map((k) => studioMethods[k as StudioMethod])
                .join(" · ")}
              　{t.definition.price === 0 ? "무료" : t.definition.price + "코인"}
            </small>
          </button>
        ))}
      </div>
      {!filtered.length && <p>조건에 맞는 프로젝트가 없습니다.</p>}
    </>
  );
}
