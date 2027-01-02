import { useState } from "react";
import type { LessonLearningPage } from "../../entities/lesson/learning";
import type { ObjectiveItem } from "../../entities/objective/model/objective";
import styles from "./LearningStudentPanel.module.css";

const groups = ["다시 살펴볼 부분", "검토 대기", "잘한 부분"] as const;
const kinds = { choice: "객관식", short: "단답형", essay: "서술형" };
function evidence(page: LessonLearningPage) {
  const { progress, answers } = page;
  const rows = answers.map(answer => ({
    page, answerId: answer.id,
    group: answer.status === "PENDING" ? 1 : ["APPROVED", "CORRECT"].includes(answer.status) ? 2 : 0,
    label: kinds[answer.kind] + " " + ({ APPROVED: "승인", CORRECT: "정답", INCORRECT: "오답", PENDING: "검토 대기", REVISION: "수정 요청" })[answer.status],
  }));
  const result = progress.finalResult;
  if (progress.attemptCount && (result === "CORRECT" || result === "INCORRECT" || result === "EXECUTION_ERROR")) {
    const outcome = result === "CORRECT" ? "정답" : result === "EXECUTION_ERROR" ? "실행 오류" : "오답";
    rows.push({ page, answerId: "", group: result === "CORRECT" ? 2 : 0, label: `코드 ${outcome} (페이지 제출 ${progress.attemptCount}회)` });
  }
  return rows;
}

export function LearningEvidence({ pages, items, onSelect }: {
  pages: LessonLearningPage[]; items: ObjectiveItem[] | null;
  onSelect: (page: LessonLearningPage, answerId: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const rows = pages.flatMap(evidence);
  if (!rows.length) return null;
  const linked = items?.flatMap(item => {
    const related = rows.filter(row => item.lessonIds.includes(row.page.progress.lessonId));
    return related.length ? [{ item, related }] : [];
  });
  return <section aria-label="풀이 요약" className={styles.evidence}>
    <h4 className={styles.subhead}>풀이 요약</h4>
    {groups.map((title, index) => {
      const matches = rows.filter(row => row.group === index);
      if (!matches.length) return null;
      const counts = new Map<string, number>();
      for (const row of matches) {
        const label = row.label.split(" (")[0];
        counts.set(label, (counts.get(label) ?? 0) + 1);
      }
      return <div key={title}>
        <strong>{title} {matches.length}건</strong>
        {matches.length > 2 && <p>{Array.from(counts, ([label, count]) => label + " " + count + "건").join(", ")}</p>}
        {matches.slice(0, expanded ? undefined : 2).map(({ page, answerId, label }) =>
          <button type="button" key={answerId || "code-" + page.progress.unitId} className={styles.link} onClick={() => onSelect(page, answerId)}>
            {page.progress.chapterTitle} › {page.progress.pageTitle} — {label}
          </button>)}
      </div>;
    })}
    {groups.some((_, i) => rows.filter(row => row.group === i).length > 2) &&
      <button className={styles.link} type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? "접기" : "풀이 전체 보기"}</button>}
    {linked && linked.length > 0 && <div><strong>평가지표별 관련 챕터 기록</strong>
      {linked.map(({ item, related }) => <p key={item.objectiveKey}>{item.title} — {groups.flatMap((name, i) => {
        const count = related.filter(row => row.group === i).length;
        return count ? [name + " " + count + "건"] : [];
      }).join(", ")}</p>)}
    </div>}
    {!items && <p>평가지표를 불러오지 못했습니다.</p>}
  </section>;
}
