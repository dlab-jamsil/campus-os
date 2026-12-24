import type { ObjectiveItem } from "../../entities/objective/model/objective";
import styles from "./LessonObjectiveView.module.css";

/** 저장 이력·최신 내용·읽기 전용 화면에서 평가지표를 같은 모양으로 보여 줍니다. */
export function LessonObjectiveView({ items, chapters, label }: { items: ObjectiveItem[]; chapters: { id: string; title: string }[]; label: string }) {
  if (!items.length) return <p className={styles.empty}>평가지표가 없어요.</p>;
  return <ol className={styles.list} aria-label={label}>
    {items.map((item, index) => {
      const linked = item.lessonIds.map(id => chapters.find(chapter => chapter.id === id)?.title).filter(Boolean);
      return <li key={item.objectiveKey}>
        <h3><span>지표 {index + 1}</span>{item.title}</h3>
        {item.description && <p className={styles.description}>{item.description}</p>}
        <dl>
          {item.rubric.map(row => <div key={row.level}>
            <dt><span aria-hidden="true">{row.level}</span><span className="sr-only">{row.level}단계 </span>{row.label}</dt>
            <dd>{row.descriptor || "기준 설명 없음"}</dd>
          </div>)}
        </dl>
        {linked.length > 0 && <p className={styles.chapters}>관련 챕터 · {linked.join(", ")}</p>}
      </li>;
    })}
  </ol>;
}
