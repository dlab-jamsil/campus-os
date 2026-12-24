import { ArrowDown, ArrowUp } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import { objectiveLimits, resizeRubric, type ObjectiveDraft } from "./lesson-objective-draft";
import styles from "./LessonObjectives.module.css";

type Props = {
  draft: ObjectiveDraft;
  index: number;
  count: number;
  chapters: { id: string; title: string }[];
  errors: Map<string, string>;
  disabled: boolean;
  onChange: (next: ObjectiveDraft) => void;
  onMove: (offset: -1 | 1) => void;
  onRemove: () => void;
};

const levelOptions = Array.from({ length: objectiveLimits.maxLevels - objectiveLimits.minLevels + 1 }, (_, i) => i + objectiveLimits.minLevels);

export function LessonObjectiveRow({ draft, index, count, chapters, errors, disabled, onChange, onMove, onRemove }: Props) {
  const base = `items[${index}]`;
  const id = (path: string) => `objective-${draft.id}-${path.replace(/[^a-z0-9]+/gi, "-")}`;
  // 오류가 있는 입력칸에 aria-invalid와 안내 문장을 연결합니다.
  const invalid = (path: string) => errors.has(path) ? { "aria-invalid": true, "aria-describedby": id(path) + "-error", "data-objective-error": path } : {};
  const message = (path: string) => errors.has(path) && <p className={styles.error} id={id(path) + "-error"}>{errors.get(path)}</p>;
  const name = draft.title.trim() || `지표 ${index + 1}`;
  const confirm = useConfirmation();
  // 입력한 단계가 빠질 때만 확인합니다. 빠진 단계는 다시 늘리면 되살아납니다.
  const setLevels = async (levels: number) => {
    const { next, lost } = resizeRubric(draft, levels);
    if (lost.length && !await confirm({
      title: "단계 수를 줄일까요?",
      description: `${lost.join("·")}단계에 적은 내용이 목록에서 빠져요. 저장하기 전에 단계 수를 다시 늘리면 되살아나요.`,
      confirmLabel: "단계 줄이기",
    })) return;
    onChange(next);
  };
  const setRubric = (level: number, field: "label" | "descriptor", value: string) =>
    onChange({ ...draft, rubric: draft.rubric.map((row, i) => i === level ? { ...row, [field]: value, edited: true } : row) });
  const toggleChapter = (chapterId: string, checked: boolean) =>
    onChange({ ...draft, lessonIds: checked ? chapters.map(item => item.id).filter(value => value === chapterId || draft.lessonIds.includes(value)) : draft.lessonIds.filter(value => value !== chapterId) });

  return <section className={styles.row} aria-labelledby={id("heading")}>
    <div className={styles.rowHead}>
      <h2 id={id("heading")} {...(errors.has(base) ? { tabIndex: -1, "aria-describedby": id(base) + "-error", "data-objective-error": base } : {})}>지표 {index + 1}</h2>
      <div className={styles.rowActions}>
        <IconButton label={`${name} 위로 옮기기`} disabled={disabled || index === 0} onClick={() => onMove(-1)}><ArrowUp aria-hidden="true" size={18} /></IconButton>
        <IconButton label={`${name} 아래로 옮기기`} disabled={disabled || index === count - 1} onClick={() => onMove(1)}><ArrowDown aria-hidden="true" size={18} /></IconButton>
        <button className={`ghost-button ${styles.remove}`} type="button" disabled={disabled} aria-label={`${name} 삭제`} onClick={onRemove}>삭제</button>
      </div>
    </div>
    {message(base)}
    <label className={styles.field} htmlFor={id("title")}><span>제목 <span aria-hidden="true">*</span></span></label>
    <input id={id("title")} required maxLength={objectiveLimits.title} disabled={disabled} value={draft.title} placeholder="예: 반복문으로 같은 동작을 줄인다" {...invalid(`${base}.title`)}
      onChange={event => onChange({ ...draft, title: event.target.value })} />
    {message(`${base}.title`)}
    <label className={styles.field} htmlFor={id("description")}><span>설명</span></label>
    <textarea id={id("description")} rows={2} maxLength={objectiveLimits.description} disabled={disabled} value={draft.description} {...invalid(`${base}.description`)}
      onChange={event => onChange({ ...draft, description: event.target.value })} />
    {message(`${base}.description`)}
    <fieldset className={styles.rubric} disabled={disabled} {...invalid(`${base}.rubric`)}>
      <legend>채점 단계</legend>
      <div className={styles.rubricHead}>
        <label>단계 수<select value={draft.rubric.length} onChange={event => void setLevels(Number(event.target.value))}>
          {levelOptions.map(value => <option key={value} value={value}>{value}단계</option>)}
        </select></label>
        <p>1단계가 가장 낮고 숫자가 클수록 목표에 가까워요.</p>
      </div>
      {message(`${base}.rubric`)}
      <div className={styles.levelColumns} aria-hidden="true"><span>단계 이름</span><span>채점 기준</span></div>
      <ol>
        {draft.rubric.map((row, level) => {
          const path = `${base}.rubric[${level}].label`;
          const descriptorPath = `${base}.rubric[${level}].descriptor`;
          return <li key={row.id}>
            <span className={styles.level} aria-hidden="true">{level + 1}</span>
            <div className={styles.levelFields}>
              <label><span className={styles.levelLabel} aria-hidden="true">단계 이름</span>
                <input aria-label={`${level + 1}단계 이름`} required maxLength={objectiveLimits.label} value={row.label} placeholder="예: 능숙" {...invalid(path)}
                  onChange={event => setRubric(level, "label", event.target.value)} /></label>
              <label><span className={styles.levelLabel} aria-hidden="true">채점 기준</span>
                <input aria-label={`${level + 1}단계 기준`} maxLength={objectiveLimits.descriptor} value={row.descriptor} placeholder="예: 반복 횟수를 스스로 바꿔 쓴다" {...invalid(descriptorPath)}
                  onChange={event => setRubric(level, "descriptor", event.target.value)} /></label>
            </div>
            {message(path)}
            {message(descriptorPath)}
          </li>;
        })}
      </ol>
    </fieldset>
    {chapters.length > 0 && <fieldset className={styles.chapters} disabled={disabled} {...invalid(`${base}.lessonIds`)}>
      <legend>관련 챕터</legend>
      <div>{chapters.map(chapter => <label key={chapter.id}>
        <input type="checkbox" checked={draft.lessonIds.includes(chapter.id)} disabled={!draft.lessonIds.includes(chapter.id) && draft.lessonIds.length >= objectiveLimits.lessons} onChange={event => toggleChapter(chapter.id, event.target.checked)} />
        <span>{chapter.title}</span>
      </label>)}</div>
      {draft.lessonIds.length >= objectiveLimits.lessons && <p className={styles.hint}>관련 챕터는 지표마다 {objectiveLimits.lessons}개까지 고를 수 있어요.</p>}
      {message(`${base}.lessonIds`)}
    </fieldset>}
  </section>;
}
