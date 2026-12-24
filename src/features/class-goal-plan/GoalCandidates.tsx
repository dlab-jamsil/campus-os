import { Check, Plus } from "lucide-react";
import type { ObjectiveItem, ObjectiveSet } from "../../entities/objective/model/objective";
import { sourceKey, type CandidateGroup } from "./goal-draft";
import styles from "./GoalCandidates.module.css";

export function GoalCandidates({ groups, selected, full, disabled, onPick, onCustom }: {
  groups: CandidateGroup[];
  selected: Set<string>;
  full: boolean;
  disabled: boolean;
  onPick: (set: ObjectiveSet, item: ObjectiveItem) => void;
  onCustom: () => void;
}) {
  const visible = groups.filter(group => group.key !== "course" || group.set.items.length);
  return <section className={styles.section} aria-labelledby="class-goal-candidates">
    <header className={styles.header}>
      <h3 id="class-goal-candidates">목표 후보</h3>
      <button type="button" className="ghost-button" disabled={disabled || full} onClick={onCustom}><Plus aria-hidden="true" size={16} />직접 추가</button>
    </header>
    {visible.length === 0
      ? <p className={styles.empty}>이 과정에 연결한 교안과 과정 지표가 없어요. 목표를 직접 추가해 주세요.</p>
      : visible.map(group => <div key={group.key} className={styles.group}>
        <h4>{group.title}{group.note && <small>{group.note}</small>}</h4>
        {group.set.items.length === 0
          ? <div className={styles.pending}>
            <p>교안 지표 준비 중이에요. 필요한 목표는 직접 추가해 주세요.</p>
            <button type="button" className="ghost-button" aria-label={`${group.title} 대신 목표 직접 추가`} disabled={disabled || full} onClick={onCustom}>직접 추가</button>
          </div>
          : <ul>{group.set.items.map(item => {
            const picked = group.set.id !== null && selected.has(sourceKey({ setId: group.set.id, objectiveKey: item.objectiveKey }));
            return <li key={item.objectiveKey}>
              <div><strong>{item.title}</strong><span>{item.levels}단계{item.description ? ` · ${item.description}` : ""}</span></div>
              <button type="button" className="ghost-button" aria-label={picked ? `${item.title} 추가됨` : `${item.title} 추가`}
                disabled={disabled || picked || full} onClick={() => onPick(group.set, item)}>
                {picked ? <><Check aria-hidden="true" size={16} />추가됨</> : <><Plus aria-hidden="true" size={16} />추가</>}
              </button>
            </li>;
          })}</ul>}
      </div>)}
  </section>;
}
