import { reportAchievementKindLabels, reportBlockTypeInfo, reportMetricLabels } from "../../entities/report-template/config";
import type { ReportTemplateSection } from "../../entities/report-template/models";
import { Modal } from "../../shared/ui/Modal";
import styles from "./TemplatePreviewModal.module.css";

/** Stand-in content. Every value is marked as an example so nobody mistakes it for a student's record. */
function SampleContent({ section }: { section: ReportTemplateSection }) {
  const { config } = section;
  switch (section.type) {
    case "TEXT":
    case "CLASS_INTRO":
      return <p className={styles.sample}>선생님이 쓴 글이 이 자리에 보여요.</p>;
    case "GOAL_LIST":
      return <ul className={styles.list}><li>예시 목표 1</li><li>예시 목표 2</li></ul>;
    case "GOAL_SCORES":
      return <ul className={styles.list}>
        <li>예시 목표 1 <span className={styles.value}>{config.scale === "PERCENT" ? "예시 백분율" : `예시 단계 (도달 기준 ${config.passLevel ?? "?"}단계)`}</span></li>
        <li>예시 목표 2 <span className={styles.value}>{config.scale === "PERCENT" ? "예시 백분율" : "예시 단계"}</span></li>
      </ul>;
    case "METRICS":
      return <dl className={styles.metrics}>{(config.metrics ?? []).map((metric) => <div key={metric}><dt>{reportMetricLabels[metric]}</dt><dd>예시 값</dd></div>)}</dl>;
    case "STRENGTHS":
      return <ul className={styles.list}><li>잘한 점 예시</li></ul>;
    case "IMPROVEMENTS":
      return <ul className={styles.list}><li>보완할 점 예시 <span className={styles.value}>지도 방법 예시</span></li></ul>;
    case "ACHIEVEMENTS":
      return <ul className={styles.list}>{(config.allowedKinds ?? []).map((kind) => <li key={kind}>{reportAchievementKindLabels[kind]} 기록 예시</li>)}</ul>;
    case "ATTENDANCE":
      return <p className={styles.sample}>리포트 기간의 출석, 지각, 결석 횟수가 보여요.</p>;
    default:
      return null;
  }
}

/** Parent view with example content, followed by the blocks only teachers and reviewers see. */
export function TemplatePreviewModal({ name, revisionLabel, sections, onClose }: { name: string; revisionLabel: string; sections: ReportTemplateSection[]; onClose: () => void }) {
  const visible = sections.filter((section) => section.type && section.parentVisible);
  const hidden = sections.filter((section) => section.type && !section.parentVisible);
  return <Modal className={styles.modal} onClose={onClose} title="보호자에게 보이는 모습">
    <p className={styles.context}>{name} {revisionLabel}. 내용은 모두 예시예요.</p>
    <article className={styles.report} aria-label={`${name} 보호자 화면 예시`}>
      {visible.length === 0 ? <p className={styles.sample}>보호자에게 보여 줄 블록이 없어요.</p> : visible.map((section) => <section key={section.key}>
        <h3>{section.label.trim() || reportBlockTypeInfo[section.type!].label}</h3>
        <SampleContent section={section} />
      </section>)}
    </article>
    {hidden.length > 0 && <section className={styles.hidden} aria-labelledby="report-preview-hidden">
      <h3 id="report-preview-hidden">보호자에게 보이지 않는 블록</h3>
      <ul>{hidden.map((section) => <li key={section.key}>{section.label.trim() || reportBlockTypeInfo[section.type!].label}</li>)}</ul>
    </section>}
  </Modal>;
}
