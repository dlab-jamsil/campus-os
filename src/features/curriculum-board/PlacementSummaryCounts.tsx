import { useEffect, useState } from "react";
import type { CurriculumPublished } from "../../entities/curriculum/models";
import type { PlacementSummary, PlacementSummaryFilter } from "../../entities/curriculum/level-up";
import styles from "./CurriculumPlacementPanel.module.css";

type Load = (filter: PlacementSummaryFilter, signal?: AbortSignal) => Promise<PlacementSummary>;

function count(data: PlacementSummary, node: string) {
  if (node === "all") return data.studentCount;
  if (node === "none") return data.unplacedCount;
  return data.nodes.find(n => n.nodeId === node)?.studentCount ?? 0;
}

export function usePlacementRoster(load: Load, refresh: number) {
  const [keyword, setKeyword] = useState("");
  const [node, setNode] = useState("all");
  const [page, setPage] = useState(0);
  const key = JSON.stringify({ keyword: keyword.trim(), node, page: String(page) });
  const [result, setResult] = useState<{ key: string; data: PlacementSummary }>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    const filter: PlacementSummaryFilter = JSON.parse(key);
    const timer = setTimeout(() => {
      load(filter, controller.signal).then(data => {
        if (controller.signal.aborted) return;
        const last = Math.max(0, Math.ceil(count(data, node) / 20) - 1);
        if (page > last) setPage(last);
        else setResult({ key, data });
      }).catch(() => {
        if (!controller.signal.aborted) { setResult(undefined); setFailed(true); }
      });
    }, filter.keyword ? 220 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [load, key, refresh, node, page]);
  const data = result?.data;
  const current = result?.key === key ? data : undefined;
  return {
    data, failed, pending: !current && !failed, members: current?.members ?? [],
    page, setPage, totalPages: current ? Math.ceil(count(current, node) / 20) : 0,
    keyword, search: (text: string) => { setKeyword(text); setPage(0); },
    node, choose: (id: string) => { setNode(id); setPage(0); },
  };
}

export function PlacementSummaryCounts({ board, roster, retry }: {
  board: CurriculumPublished; roster: ReturnType<typeof usePlacementRoster>; retry: () => void;
}) {
  const { data, failed, node, choose } = roster;
  const options = [{ id: "all", title: "전체" }, { id: "none", title: "미배치" },
    ...board.content.courses.filter(c => c.id === node || (data && count(data, c.id)))];
  return <section className={styles.summary} aria-label="전체 배치 요약">
    {failed && <><p role="alert">수강 현황을 불러오지 못했습니다.</p><button type="button" className="ghost-button" onClick={retry}>요약 다시 불러오기</button></>}
    {data && <>
      <div className={styles.courses}>{options.map(c =>
        <button type="button" key={c.id} aria-pressed={node === c.id} onClick={() => choose(c.id)}>
          <span>{c.title}</span> <strong>{count(data, c.id)}명</strong>
        </button>)}</div>
      <select aria-label="과정 선택" value={node} onChange={event => choose(event.target.value)}>
        {options.map(c => <option key={c.id} value={c.id}>{c.title} {count(data, c.id)}명</option>)}
      </select>
    </>}
  </section>;
}
