import { useEffect, useRef } from "react";
import { serializeReportBlocks } from "../../../entities/portal-report/block-content";
import type { EditorBlock, ReportDocument, ReportPeriod } from "../../../entities/portal-report/block-models";
import { blockSummary } from "./block-summary";
import styles from "./ReportBlockEditor.module.css";

type Props = { mine: EditorBlock[]; minePeriod: ReportPeriod | null; latest: ReportDocument; labelOf: (key: string) => string; disabled: boolean; onResolve: (useLatest: boolean) => void };

/** After a 409, shows only the sections that differ so the writer can keep their input or take the saved version. */
export function ReportConflictPanel({ mine, minePeriod, latest, labelOf, disabled, onResolve }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  // Save sits in the sticky bar far below, so bring the comparison into view and move focus to it.
  // scroll-margin-top keeps the error message right above the panel visible too.
  useEffect(() => {
    const title = heading.current, section = title?.parentElement, alert = section?.previousElementSibling;
    if (!title || !section) return;
    if (alert?.getAttribute("role") === "alert") title.style.scrollMarginTop = `${section.getBoundingClientRect().top - alert.getBoundingClientRect().top + title.offsetTop - section.offsetTop + 16}px`;
    title.scrollIntoView?.({ block: "start" }); title.focus({ preventScroll: true });
  }, []);
  const wire = (blocks: EditorBlock[]) => new Map(serializeReportBlocks(blocks).map(item => [item.key, JSON.stringify(item)]));
  const minePlain = wire(mine), latestPlain = wire(latest.blocks);
  const changed = latest.blocks.filter(block => minePlain.get(block.key) !== latestPlain.get(block.key));
  const period = (value: ReportPeriod | null) => value ? `${value.from} ~ ${value.through}` : "(기간 없음)";
  const periodChanged = period(minePeriod) !== period(latest.period);
  return <section className={styles.conflict} aria-labelledby="report-conflict-title">
    <h3 id="report-conflict-title" ref={heading} tabIndex={-1}>최신 작성본과 비교</h3>
    {changed.length === 0 && !periodChanged ? <p className={styles.meta}>내용은 같아요. 어느 쪽을 골라도 결과가 같아요.</p> : <dl className={styles.compare}>{periodChanged && <div><dt>집계 기간</dt><dd><span>내가 보던 기간</span>{period(minePeriod)}</dd><dd><span>최신 저장본</span>{period(latest.period)} · 어느 쪽을 골라도 최신 기간이 적용돼요.</dd></div>}{changed.map(block => {
      const own = mine.find(item => item.key === block.key);
      return <div key={block.key}><dt>{labelOf(block.key)}</dt><dd><span>내 입력</span>{own ? blockSummary(own, latest) : "(없음)"}</dd><dd><span>최신 저장본</span>{blockSummary(block, latest)}</dd></div>;
    })}</dl>}
    <div className={styles.actions}><button type="button" className="ghost-button" disabled={disabled} onClick={() => onResolve(true)}>최신 내용 사용</button><button type="button" className="ghost-button" disabled={disabled} onClick={() => onResolve(false)}>내 입력으로 계속 작성</button></div>
  </section>;
}
