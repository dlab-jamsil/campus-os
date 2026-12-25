import { Suspense, useState } from "react";
import { lazyWithRetry } from "../../shared/lib/lazy-with-retry";
import type {
  LessonCodeLanguage,
  LessonCodeRunInput,
  LessonCodeRunResult,
  LessonGradingRule,
  LessonUnit,
} from "../../entities/models";
import type { LessonExercise } from "./LessonExerciseTabs";
import type { PageGuideEditor } from "./usePageGuideEditor";
import { LessonCodeLoadBoundary } from "./LessonCodeLoadBoundary";
import { ExerciseGuideFields } from "./ExerciseGuideFields";
import { ExpectedOutputButton } from "./ExpectedOutputButton";
import { LessonGradingEditor } from "./LessonGradingEditor";
import styles from "./ClassroomActivityEditor.module.css";

const CodeEditor = lazyWithRetry(() => import("./LessonCodeEditor").then((module) => ({ default: module.LessonCodeEditor })));
type CodeBlock = Extract<LessonExercise, { type: "code" }>;
type CodeTab = "starter" | "solution" | "tests";

function AuthorCode({
  label,
  language,
  value,
  onChange,
  readOnly,
}: {
  label: string;
  language: LessonCodeLanguage;
  value: string;
  onChange: (code: string) => void;
  readOnly?: boolean;
}) {
  return (
    <LessonCodeLoadBoundary
      fallback={
        <textarea
          className={styles.fallback}
          aria-label={label}
          value={value}
          readOnly={readOnly}
          onChange={(e) => onChange(e.target.value)}
        />
      }
    >
      <Suspense fallback={<p role="status">코드 편집기를 여는 중…</p>}>
        <CodeEditor
          ariaLabel={label}
          fillAvailableSpace
          language={language}
          value={value}
          readOnly={readOnly}
          onChange={onChange}
        />
      </Suspense>
    </LessonCodeLoadBoundary>
  );
}

export function ClassroomCodeAuthoring({
  block,
  unit,
  lessonId,
  update,
  onRules,
  onRun,
  guide,
  onAddSteps,
}: {
  block: CodeBlock;
  unit: LessonUnit;
  lessonId: string;
  update: (block: CodeBlock) => void;
  onRules: (rules: LessonGradingRule[]) => void;
  onRun: (input: LessonCodeRunInput) => Promise<LessonCodeRunResult>;
  guide: PageGuideEditor;
  onAddSteps: () => void;
}) {
  const [tab, setTab] = useState<CodeTab>("starter");
  const rules = unit.gradingRules?.filter((rule) => rule.blockId === block.id) ?? [];
  const count = rules[0]?.tests.length ?? 0;
  const follow = rules[0]?.comparison === "CODE_LINES";
  const tabs: [CodeTab, string][] =
    follow
      ? [
          ["starter", "단계 시작 코드"],
          ["tests", "단계 완료 기준"],
        ]
      : [
          ["starter", "스타터 코드"],
          ["solution", "정답 코드"],
          ["tests", "채점 테스트"],
        ];
  return (
    <div className={styles.codeWorkspace}>
      <div className={styles.codeTabs} role="group" aria-label="코드 문제 편집">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>
            {label}
            {id === "tests" && !follow && count > 0 && <span> ({count})</span>}
          </button>
        ))}
        {follow && (
          <button type="button" className={styles.addSteps} onClick={onAddSteps}>
            단계 추가
          </button>
        )}
      </div>
      {tab === "starter" && <>
            <p className={styles.caption}>학생이 실습을 열면 이 코드에서 시작합니다.</p>
            <AuthorCode
              key="starter"
              label="시작 코드"
              language={block.language}
              value={block.code}
              onChange={(code) => update({ ...block, code })}
            />
          </>}
      {tab === "solution" && (
        <ExerciseGuideFields
          model={guide}
          code
          renderCode={
            (value, onChange) => (
                  <AuthorCode
                    key="solution"
                    label="정답 코드"
                    language={block.language}
                    value={value}
                    onChange={onChange}
                    readOnly={guide.busy}
                  />
                )
          }
        />
      )}
      {tab === "tests" && (
        <div className={styles.testSheet}>
          {block.language === "python" ? (
            <>
              <LessonGradingEditor blocks={[block]} rules={rules} onChange={onRules} />
              {!follow && (
                <ExpectedOutputButton
                  lessonId={lessonId}
                  unitId={unit.id}
                  blockId={block.id}
                  solution={guide.guide?.sampleCode}
                  rules={rules}
                  onRun={onRun}
                  onChange={(rule) => onRules([rule])}
                />
              )}
            </>
          ) : (
            <p>자동 채점은 Python 실습에서 사용할 수 있습니다.</p>
          )}
        </div>
      )}
    </div>
  );
}
