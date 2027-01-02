import { useEffect, useRef, useState } from "react";
import { actions, type HistoryFilters, type HistoryItem, type HistoryLoader } from "../../entities/operation/api/enrollment-history";
import styles from "./EnrollmentHistory.module.css";

const days: Record<string, string> = { MONDAY: "월", TUESDAY: "화", WEDNESDAY: "수", THURSDAY: "목", FRIDAY: "금", SATURDAY: "토", SUNDAY: "일" };
const stamp = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul", dateStyle: "short", timeStyle: "short" });

function Change({ row }: { row: HistoryItem }) {
  const time = stamp.format(new Date(row.changedAt));
  const group = [row.sourceClass, row.className].filter(Boolean).join(" → ");
  return <details className={styles.row}>
    <summary>
      <time dateTime={row.changedAt}>{time.slice(5)}</time>
      <strong>{actions[row.action]}</strong>
      <span>{row.student} · {group}</span>
      <span className={styles.more}>자세히 보기</span><span className={styles.less}>접기</span>
    </summary>
    <dl>
      <dt>학생</dt><dd>{row.student}</dd>
      <dt>수업</dt><dd>{group} ({row.semester}, {days[row.day]}요일 {row.start})</dd>
      <dt>변경자</dt><dd>{row.actor || "확인 불가"}</dd>
      <dt>변경 시각</dt><dd>{time}</dd>
      <dt>적용일</dt><dd>{row.effectiveDate}</dd>
      <dt>{row.action.startsWith("SESSION_") ? "해당 회차 명단" : "오늘 수강 명단"}</dt><dd>{row.className}에 {row.onRoster ? "포함됨" : "없음"}</dd>
    </dl>
  </details>;
}

function Results({ filters, load }: { filters: HistoryFilters; load: HistoryLoader }) {
  const [rows, setRows] = useState<HistoryItem[]>([]);
  const [cursor, setCursor] = useState<string>();
  const [next, setNext] = useState<string | null>();
  const [retry, setRetry] = useState(0);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setStatus("loading");
    async function fetchPage() {
      await Promise.resolve();
      if (signal.aborted) return;
      const page = await load(filters, cursor, signal);
      if (signal.aborted) return;
      setRows(previous => cursor ? [...previous, ...page.items] : page.items);
      setNext(page.nextCursor);
      setStatus("ready");
    }
    void fetchPage().catch(() => { if (!signal.aborted) setStatus("error"); });
    return () => controller.abort();
  }, [filters, cursor, load, retry]);
  useEffect(() => {
    if (!button.current || !next || status !== "ready" || !window.IntersectionObserver) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) setCursor(next);
    }, { rootMargin: "120px" });
    observer.observe(button.current);
    return () => observer.disconnect();
  }, [next, status]);
  return <>
    {rows.map(row => <Change key={row.key} row={row} />)}
    {status === "loading" ? <p role="status">기록을 불러오는 중…</p>
      : status === "error" ? <p role="alert">기록을 불러오지 못했습니다. <button className="secondary-button" type="button" onClick={() => setRetry(n => n + 1)}>다시 시도</button></p>
      : next ? <button className="secondary-button" type="button" ref={button} onClick={() => setCursor(next)}>이전 기록 더 보기</button>
      : <p role="status">{rows.length ? "마지막 기록입니다." : "조건에 맞는 변경 이력이 없습니다."}</p>}
  </>;
}

export function EnrollmentHistory({ load }: { load: HistoryLoader }) {
  const [filters, setFilters] = useState<HistoryFilters>({});
  const [version, setVersion] = useState(0);
  function apply(values: HistoryFilters) {
    setFilters(values);
    setVersion(v => v + 1);
  }
  return <section aria-label="수강 변경 이력" className={styles.panel}>
    <details className={styles.search}>
      <summary>필터 {Object.keys(filters).length || ""}</summary>
      <form onSubmit={event => {
        event.preventDefault();
        const entries = Array.from(new FormData(event.currentTarget), ([key, value]) => [key, String(value).trim()]).filter(([, value]) => value);
        apply(Object.fromEntries(entries));
      }} onReset={() => apply({})}>
        <label>학생 이름<input name="student" maxLength={100} autoComplete="off" /></label>
        <label>수업명<input name="className" maxLength={120} /></label>
        <label>변경일<input name="date" type="date" /></label>
        <label>변경 유형<select name="action"><option value="">전체</option>{Object.entries(actions).map(([key,label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <button className="primary-button" type="submit">조회</button>
        <button className="secondary-button" type="reset">초기화</button>
      </form>
    </details>
    <Results key={version} filters={filters} load={load} />
  </section>;
}
