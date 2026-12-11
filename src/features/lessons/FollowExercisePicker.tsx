import { useContext, useEffect, useMemo, useState } from "react";
import { studioMethods, type StudioMethod, type StudioTemplate } from "../../entities/lesson/classroom-studio";
import { buildFollowExercise, followSteps } from "../../entities/lesson/follow-exercise";
import type { LessonUnit } from "../../entities/models";
import { ClassroomStudioContext } from "./classroom-studio-context";
import activity from "./ClassroomActivityEditor.module.css";

export function FollowExercisePicker({
  unit,
  onClose,
  onAdd,
}: {
  unit: LessonUnit;
  onClose: () => void;
  onAdd: (value: ReturnType<typeof buildFollowExercise>) => void;
}) {
  const api = useContext(ClassroomStudioContext);
  const [templates, setTemplates] = useState<StudioTemplate[]>([]),
    [project, setProject] = useState(""),
    [method, setMethod] = useState(""),
    [code, setCode] = useState(""),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api
      ?.load()
      .then((data) => {
        if (active) setTemplates(data.templates);
      })
      .catch(() => {
        if (active) setError("예제 목록을 읽지 못했습니다. 직접 코드를 입력할 수 있습니다.");
      });
    return () => {
      active = false;
    };
  }, [api]);
  const projects = templates.filter((t) => Object.values(t.definition.cats).some((v) => v.demo));
  const selected = projects.find((t) => t.key === project);
  const methods = Object.entries(selected?.definition.cats ?? {}).filter(([, v]) => v.demo);
  const selectProject = (key: string) => {
    const template = projects.find((t) => t.key === key);
    const first = Object.entries(template?.definition.cats ?? {}).find(([, v]) => v.demo);
    setProject(key);
    setMethod(first?.[0] ?? "");
    setCode(first?.[1].demo ?? "");
  };
  const steps = useMemo(() => followSteps(code), [code]);
  const blockCount = steps.reduce((sum, s) => sum + 3 + (s.note ? 1 : 0), selected ? 1 : 0);
  const tooLarge = unit.blocks.length + blockCount > 100 || (unit.gradingRules?.length ?? 0) + steps.length > 20;
  return (
    <section className={activity.form} aria-label="프로젝트 따라 만들기">
      {error && <p role="status">{error}</p>}
      <label>
        프로젝트 예제
        <select value={project} onChange={(e) => selectProject(e.target.value)}>
          <option value="">직접 입력</option>
          {projects.map((t) => (
            <option key={t.key} value={t.key}>
              {t.definition.title}
            </option>
          ))}
        </select>
      </label>
      {selected && (
        <label>
          만드는 방법
          <select
            value={method}
            onChange={(e) => {
              setMethod(e.target.value);
              setCode(selected.definition.cats[e.target.value as StudioMethod]?.demo ?? "");
            }}
          >
            {methods.map(([key]) => (
              <option key={key} value={key}>
                {studioMethods[key as StudioMethod]}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        따라 만들 Python 코드
        <textarea rows={7} maxLength={100000} value={code} onChange={(e) => setCode(e.target.value)} />
      </label>
      <p>
        빈 줄을 기준으로 나눕니다. 직접 나누려면 단계 사이에 <code># ---</code>를 입력하세요.
      </p>
      {steps.length > 0 && (
        <p role="status">
          {steps.length}단계 ·{" "}
          {tooLarge
            ? "페이지 한도를 넘습니다. 예제를 나누어 주세요."
            : "각 단계에 예제, 시작 코드와 채점 기준을 추가합니다."}
        </p>
      )}
      <button
        type="button"
        className="primary-button"
        disabled={!steps.length || tooLarge}
        onClick={() => onAdd(buildFollowExercise(steps, selected?.key))}
      >
        페이지에 단계 추가
      </button>
        <button type="button" className={activity.cancel} onClick={onClose}>
          취소
        </button>
    </section>
  );
}
