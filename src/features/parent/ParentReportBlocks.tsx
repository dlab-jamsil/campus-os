import type { ReactNode } from "react";
import type { ParentReport, ParentWork } from "../../entities/parent/models";
import { parentDate } from "../../entities/parent/config";
import { parentReportBlockTypeLabels, parentReportMetricLabels, parentReportMetricValue } from "../../entities/parent/report-block-config";
import type { ParentReportAchievementRecord, ParentReportBlock, ParentReportBlockContent } from "../../entities/parent/report-block-models";
import { ParentReportAttendanceSummary } from "./ParentReportAttendanceSummary";
import { ParentReportGoalScores } from "./ParentReportGoalScores";
import { ParentWorkCard } from "./ParentWorkCard";
import styles from "./ParentReportBlocks.module.css";

type Context = { works: ParentWork[]; timezone: string; onRefresh: () => void };

function Records({ title, records }: { title: string; records: ParentReportAchievementRecord[] }) {
  if (records.length === 0) return null;
  return <div className={styles.group}><h5>{title}</h5><ul className={styles.records}>{records.map(record => <li key={record.id}><strong>{record.title}</strong>{(record.detail || record.date) && <span className={styles.meta}>{[record.detail, record.date && parentDate(record.date)].filter(Boolean).join(" · ")}</span>}</li>)}</ul></div>;
}

function GoalTag({ title }: { title: string | null }) {
  return title ? <span className={styles.goalTag}>관련 목표 · {title}</span> : null;
}

/** Returns null when the block has nothing a parent can read, so empty sections never render. */
function blockBody(block: ParentReportBlock, { works, timezone, onRefresh }: Context): ReactNode {
  switch (block.type) {
    case "TEXT": case "CLASS_INTRO": return block.value.text.trim() ? <p className={styles.text}>{block.value.text}</p> : null;
    case "GOAL_LIST": {
      const { goals, studentNote } = block.value;
      if (goals.length === 0 && !studentNote) return null;
      return <>{goals.length > 0 && <ol className={styles.goals}>{goals.map(goal => <li key={goal.goalKey}><strong>{goal.title}</strong>{goal.description && <p>{goal.description}</p>}</li>)}</ol>}{studentNote && <div className={styles.note}><h5>선생님 한마디</h5><p>{studentNote}</p></div>}</>;
    }
    case "GOAL_SCORES": return block.value.items.length > 0 ? <ParentReportGoalScores items={block.value.items} attainment={block.value.attainment} /> : null;
    case "METRICS": return block.value.items.length > 0 ? <dl className={styles.metrics}>{block.value.items.map(item => <div key={item.metric}><dt>{parentReportMetricLabels[item.metric]}</dt><dd>{parentReportMetricValue(item.metric, item.value)}</dd></div>)}</dl> : null;
    case "STRENGTHS": return block.value.items.length > 0 ? <ul className={styles.items}>{block.value.items.map((item, i) => <li key={`${item.goalKey ?? "free"}:${i}`}><GoalTag title={item.goalTitle} /><p>{item.text}</p></li>)}</ul> : null;
    case "IMPROVEMENTS": return block.value.items.length > 0 ? <ul className={styles.items}>{block.value.items.map((item, i) => <li key={`${item.goalKey ?? "free"}:${i}`}><GoalTag title={item.goalTitle} /><p>{item.issue}</p>{item.remedy.trim() && <div className={styles.remedy}><h5>이렇게 도와줄게요</h5><p>{item.remedy}</p></div>}</li>)}</ul> : null;
    case "ACHIEVEMENTS": {
      const linked = block.value.workIds.flatMap(id => works.find(work => work.id === id) ?? []);
      const { certifications, contests, extra } = block.value;
      if (linked.length + certifications.length + contests.length + extra.length === 0) return null;
      return <>
        {linked.length > 0 && <div className={styles.group}><h5>작품</h5><div className={styles.works}>{linked.map(work => <ParentWorkCard key={work.id} work={work} timezone={timezone} onRefresh={onRefresh} />)}</div></div>}
        <Records title="자격증" records={certifications} />
        <Records title="대회" records={contests} />
        {extra.length > 0 && <div className={styles.group}><h5>그 밖의 활동</h5><ul className={styles.records}>{extra.map((item, i) => <li key={`${item.title}:${i}`}><strong>{item.title}</strong>{item.description && <span className={styles.meta}>{item.description}</span>}</li>)}</ul></div>}
      </>;
    }
    case "ATTENDANCE": return <ParentReportAttendanceSummary summary={block.value.summary} />;
    default: return null; // Types added after this release are skipped.
  }
}

/** Renders schemaVersion 2 blocks in template order. Falls back to the shared body if no block is readable. */
export function ParentReportBlocks({ report, content, timezone, onRefresh }: { report: ParentReport; content: ParentReportBlockContent; timezone: string; onRefresh: () => void }) {
  const rendered = content.blocks.flatMap(block => {
    const body = blockBody(block, { works: report.approvedWorks, timezone, onRefresh });
    if (body === null) return [];
    const badge = parentReportBlockTypeLabels[block.type];
    return [<section key={block.key} className={styles.block} data-block-type={block.type}>
      <div className={styles.heading}><h4>{block.label}</h4>{badge && !block.label.includes(badge) && <span className={styles.badge}>{badge}</span>}</div>
      {body}
    </section>];
  });
  if (rendered.length > 0) return <>{rendered}</>;
  return report.body.trim() ? <section className={styles.block}><h4>선생님 피드백</h4><p className={styles.text}>{report.body}</p></section> : <p className={styles.meta}>이 리포트에서 보여 줄 내용이 없어요. 궁금한 점은 학원으로 문의해 주세요.</p>;
}
