import { isLessonExercise } from "../../entities/lesson/exercises";
import { visibleLessonBlocks } from "../../entities/lesson/page-settings";
import { useState } from "react";
import { ArrowUpRight, Search } from "lucide-react";
import type { Lesson } from "../../entities/models";
import styles from "./ClassroomHome.module.css";

export function ClassroomActivities({ chapters, onOpen }: { chapters: Lesson[]; onOpen: (chapter: Lesson, page: string, exercise: string) => void }) {
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState("");
  const rows = chapters.flatMap(chapter => (chapter.units ?? []).flatMap(unit => {
    const exercises = visibleLessonBlocks(unit).filter(isLessonExercise);
    const types = new Set(exercises.map(block => block.type === "question" ? "문제" : "코드"));
    const target = exercises.find(block => block.type === (kind === "문제" ? "question" : "code")) ?? exercises[0];
    return unit.id && target ? [{ exercise: target.id, chapter, page: unit.id, title: unit.title, types: [...types] }] : [];
  }));
  const results = rows.filter(row => (!kind || row.types.some(type => type === kind)) && (row.chapter.title + " " + row.title).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  return <div className={styles.home}><section className={styles.contents}>
    <div className={styles.titleRow}><h1>실습 찾기</h1><label className={styles.search}><Search size={16} /><input type="search" aria-label="실습 검색" placeholder="챕터·실습 검색" value={query} onChange={event => setQuery(event.target.value)} /></label></div>
    <div className={styles.filters} role="group" aria-label="실습 종류">{["", "문제", "코드"].map(item => <button type="button" key={item} aria-pressed={item === kind} onClick={() => setKind(item)}>{item || "전체"}</button>)}</div>
    {results.map(row => <section className={styles.chapter} key={row.page}><button type="button" className={styles.activity} onClick={() => onOpen(row.chapter, row.page, row.exercise)}><span className={styles.chapterName}><small>{row.chapter.title} · {row.types.join(" · ")}</small><strong>{row.title}</strong></span><ArrowUpRight size={17} /></button></section>)}
    {!results.length && <p role="status">{rows.length ? "검색 결과가 없습니다." : "이 교안에는 등록된 코드 실습이나 문제가 없습니다."}</p>}
  </section></div>;
}
