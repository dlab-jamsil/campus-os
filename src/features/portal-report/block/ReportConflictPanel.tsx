import { serializeReportBlocks } from "../../../entities/portal-report/block-content";
import type { EditorBlock, ReportDocument } from "../../../entities/portal-report/block-models";
import { blockSummary } from "./block-summary";
import styles from "./ReportBlockEditor.module.css";

type Props = { mine: EditorBlock[]; latest: ReportDocument; labelOf: (key: string) => string; disabled: boolean; onResolve: (useLatest: boolean) => void };

/** After a 409, shows only the sections that differ so the writer can keep their input or take the saved version. */
export function ReportConflictPanel({ mine, latest, labelOf, disabled, onResolve }: Props) {
  const wire = (blocks: EditorBlock[]) => new Map(serializeReportBlocks(blocks).map(item => [item.key, JSON.stringify(item)]));
  const minePlain = wire(mine), latestPlain = wire(latest.blocks);
  const changed = latest.blocks.filter(block => minePlain.get(block.key) !== latestPlain.get(block.key));
  return <section className={styles.conflict} aria-labelledby="report-conflict-title">
    <h3 id="report-conflict-title">최신 작성본과 비교</h3>
    {changed.length === 0 ? <p className={styles.meta}>내용은 같아요. 어느 쪽을 골라도 결과가 같아요.</p> : <dl className={styles.compare}>{changed.map(block => {
      const own = mine.find(item => item.key === block.key);
      return <div key={block.key}><dt>{labelOf(block.key)}</dt><dd><span>내 입력</span>{own ? blockSummary(own, latest) : "(없음)"}</dd><dd><span>최신 저장본</span>{blockSummary(block, latest)}</dd></div>;
    })}</dl>}
    <div className={styles.actions}><button type="button" className="ghost-button" disabled={disabled} onClick={() => onResolve(true)}>최신 내용 사용</button><button type="button" className="ghost-button" disabled={disabled} onClick={() => onResolve(false)}>내 입력으로 계속 작성</button></div>
  </section>;
}
