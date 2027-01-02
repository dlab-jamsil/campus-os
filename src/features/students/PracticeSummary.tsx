import type { PracticeSummaryData } from "../../entities/student/api/practice-summary-repository";
import { formatKoreaShortDate } from "../../shared/lib/korea-date";
import styles from "./PracticeSummary.module.css";

type Query = { from: string; through: string; data: PracticeSummaryData | "failed" | undefined; retry: () => void };

function activity(ms: number) {
  if (ms > 0 && ms < 60000) return "1분 미만";
  const minutes = Math.floor(ms / 60000);
  return minutes < 60 ? `${minutes}분` : `${Math.floor(minutes / 60)}시간 ${minutes % 60}분`;
}

function Stats({ data }: { data: PracticeSummaryData }) {
  if (!data.attempts && !data.solved && !data.activeMs && !data.score) return <p>이 기간에 정규 문제를 연습한 기록이 없습니다.</p>;
  return <dl>
    <div><dt>해결한 정규 문제</dt><dd>{data.solved}개</dd></div>
    <div><dt>시도</dt><dd>{data.attempts}회</dd></div>
    <div><dt>활동 시간</dt><dd>{activity(data.activeMs)}</dd></div>
    <div><dt>최근 학습 점수</dt><dd>{data.score ? `${data.score.value} / ${data.score.maximum}점` : "기록 없음"}</dd></div>
  </dl>;
}

export function PracticeSummary({ query }: { query: Query | null }) {
  if (!query) return null;
  return <section className={`section-panel ${styles.panel}`} aria-label="Python 연습">
    <header><h2>Python 연습</h2><span>{formatKoreaShortDate(query.from)} ~ {formatKoreaShortDate(query.through)}</span></header>
    {query.data === "failed" ? <p role="alert">연습 기록을 불러오지 못했습니다. <button type="button" className="ghost-button" onClick={query.retry}>다시 불러오기</button></p>
      : query.data ? <Stats data={query.data} /> : <p role="status">연습 기록을 불러오는 중입니다.</p>}
  </section>;
}
