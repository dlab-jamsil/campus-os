import { useEffect, useState } from "react";
import type { CurriculumPublished } from "../../entities/curriculum/models";
import type { PlacementSummary, PlacementSummaryFilter } from "../../entities/curriculum/level-up";
import styles from "./CurriculumPlacementPanel.module.css";
export function PlacementSummaryCounts({ board, filter, refresh, load }: { board: CurriculumPublished; filter: PlacementSummaryFilter; refresh: number; load: (filter: PlacementSummaryFilter, signal?: AbortSignal) => Promise<PlacementSummary> }) {
  const [data, setData] = useState<PlacementSummary | null>(null);
  const [error, setError] = useState(false); const [retry, setRetry] = useState(0);
  const key = JSON.stringify(filter);
  useEffect(() => {
    const controller = new AbortController(); setData(null); setError(false);
    load(JSON.parse(key) as PlacementSummaryFilter, controller.signal).then(value => { if (!controller.signal.aborted) setData(value); }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [key, load, refresh, retry]);
  return <section className={styles.summary} aria-label="전체 배치 요약">
    {error ? <><p role="alert">배치 요약을 불러오지 못했습니다.</p><button type="button" className="ghost-button" onClick={() => setRetry(n => n + 1)}>요약 다시 불러오기</button></> : !data ? <p role="status">전체 배치 인원을 확인하는 중입니다.</p> : <><strong>전체 {data.studentCount}명 · 미배치 {data.unplacedCount}명</strong><ul>{board.content.courses.filter(course => data.nodes.some(n => n.nodeId === course.id && n.studentCount > 0)).map(course => <li key={course.id}>{course.title} <strong>{data.nodes.find(n => n.nodeId === course.id)?.studentCount ?? 0}명</strong></li>)}</ul></>}
  </section>;
}
