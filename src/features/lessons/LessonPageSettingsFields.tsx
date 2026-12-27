import { ChevronDown, RotateCcw, Settings2 } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import type { LessonUnit } from "../../entities/models";
import {
  defaultStudyOptions,
  type LessonStudyOptions,
  pageSettings,
  lessonTypes,
  lessonTypeLabels,
  type LessonPageSettings,
} from "../../entities/lesson/page-settings";
import { useId, useState } from "react";
import styles from "./LessonPageSettingsFields.module.css";

export function LessonPageSettingsFields({
  unit,
  onChange,
  onStudyChange,
  onRestore,
  restoring,
}: {
  unit: LessonUnit;
  onChange: (settings: LessonPageSettings) => void;
  onStudyChange: (options: LessonStudyOptions) => void;
  onRestore: () => void;
  restoring: boolean;
}) {
  const options = unit.studyOptions ?? defaultStudyOptions;
  const settings = pageSettings(unit);
  // 본문이 첫 화면 위쪽에서 시작하도록 페이지 설정은 제목 줄의 요약 버튼 뒤로 접습니다.
  const [open, setOpen] = useState(false);
  const id = useId();
  const graded = ["code", "quiz"].includes(settings.lessonType) && settings.graded;
  const summary = lessonTypeLabels[settings.lessonType] + (graded ? " · 채점" : "");
  return (<>
    <button type="button" className={styles.toggle} aria-label={`페이지 설정: ${summary}`} aria-expanded={open} aria-controls={id} title="페이지 설정" onClick={() => setOpen((value) => !value)}>
      <Settings2 size={16} aria-hidden="true" /><span>{summary}</span><ChevronDown size={14} aria-hidden="true" />
    </button>
    {open && <div className={styles.row} id={id} role="group" aria-label="레슨 설정">
      <label className={styles.hint}>
        배울 문법
        <input
          aria-label="배울 문법"
          maxLength={150}
          placeholder="예: print(), 문자열"
          value={settings.subtitle}
          onChange={(e) => onChange({ ...settings, subtitle: e.target.value })}
        />
      </label>
      <label>
        레슨 유형
        <select
          aria-label="레슨 유형"
          value={settings.lessonType}
          onChange={(e) =>
            onChange({
              ...settings,
              lessonType: e.target.value as LessonPageSettings["lessonType"],
            })
          }
        >
          {lessonTypes.map((type) => (
            <option value={type} key={type}>
              {lessonTypeLabels[type]}
            </option>
          ))}
        </select>
      </label>
      {["code", "quiz"].includes(settings.lessonType) && (
        <label className={styles.graded}>
          <input
            type="checkbox"
            aria-label="성적 반영"
            checked={settings.graded}
            onChange={(e) =>
              onChange({ ...settings, graded: e.target.checked })
            }
          />
          성적 반영
        </label>
      )}
      <IconButton label="되돌리기"
        type="button"
        disabled={restoring}
        onClick={onRestore}
><RotateCcw aria-hidden="true" size={17} /></IconButton>
      <div className={styles.options}>
        <label>문제 표시
          <select value={options.showExercisesImmediately ? "always" : "end"}
            onChange={event => onStudyChange({ ...options, showExercisesImmediately: event.target.value === "always" })}>
            <option value="end">본문 끝에서</option>
            <option value="always">처음부터</option>
          </select>
        </label>
        {!options.showExercisesImmediately && <label className={styles.graded}>
          <input type="checkbox" checked={options.openOnReview}
            onChange={event => onStudyChange({ ...options, openOnReview: event.target.checked })} />
          복습할 때 바로 표시
        </label>}
        <label className={styles.graded}>
          <input type="checkbox" checked={options.allowExampleRun}
            onChange={event => onStudyChange({ ...options, allowExampleRun: event.target.checked })} />
          예제 실행 허용
        </label>
        {options.allowExampleRun && <label className={styles.graded}>
          <input type="checkbox" checked={options.allowExampleEdit}
            onChange={event => onStudyChange({ ...options, allowExampleEdit: event.target.checked })} />
          예제 수정 허용
        </label>}
      </div>
    </div>}
  </>);
}
