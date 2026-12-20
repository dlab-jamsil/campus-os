import { createContext, useContext } from "react";
import styles from "./ScheduleManagementModals.module.css";

type Stage = { nodeId: string; title: string; courseIds: string[] };
export const CurriculumStages = createContext<Stage[]>([]);

export function CurriculumStageSelect({ courseId, value = "", disabled, onChange }: {
  courseId: string; value?: string; disabled?: boolean; onChange: (value: string) => void;
}) {
  const stages = useContext(CurriculumStages);
  if (!stages.length && !value) return null;
  const defaults = stages.filter(stage => stage.courseIds.includes(courseId)).map(stage => stage.title);
  return <label className={styles.wide}>
    <span>커리큘럼 단계</span>
    <select value={value} disabled={disabled || !stages.length} onChange={event => onChange(event.target.value)}>
      <option value="">{defaults.length ? "과정 기본값 · " + defaults.join(", ") : "지정 안 함"}</option>
      {value && !stages.some(stage => stage.nodeId === value) && <option disabled value={value}>기존 단계</option>}
      {stages.map(stage => <option key={stage.nodeId} value={stage.nodeId}>{stage.title}</option>)}
    </select>
  </label>;
}
