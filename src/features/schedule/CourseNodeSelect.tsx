import type { CourseDefinition, LearningProgram } from "../../entities/models";
import type { CreateScheduleClassInput } from "../../entities/schedule/api/schedule-repository";
import styles from "./ScheduleManagementModals.module.css";

type CourseChoice = { courseId: string; learningStageId: string | null; label: string; value: string };

export const courseChoices = (courses: CourseDefinition[], programs: LearningProgram[], current?: Pick<CreateScheduleClassInput, "courseId" | "learningStageId">): CourseChoice[] => {
  const assignable = new Set(courses.filter((course) => course.status !== "사용 안 함" || course.id === current?.courseId).map((course) => course.id));
  const stagedCourseIds = new Set<string>();
  const staged = programs.flatMap((program) => program.tracks.flatMap((track) => track.items
    .filter((stage) => assignable.has(stage.courseId))
    .map((stage) => {
      stagedCourseIds.add(stage.courseId);
      return { courseId: stage.courseId, learningStageId: stage.id, label: `${program.name} · ${track.label} · ${stage.courseName}`, value: `stage:${stage.id}` };
    })));
  const standalone = courses
    .filter((course) => assignable.has(course.id) && (!stagedCourseIds.has(course.id) || (course.id === current?.courseId && !current.learningStageId)))
    .map((course) => ({ courseId: course.id, learningStageId: null, label: `${course.name} · 로드맵 미지정`, value: `course:${course.id}` }));
  return [...staged, ...standalone];
};

const choiceValue = (draft: Pick<CreateScheduleClassInput, "courseId" | "learningStageId">) => draft.learningStageId ? `stage:${draft.learningStageId}` : `course:${draft.courseId}`;

export function CourseNodeSelect<T extends CreateScheduleClassInput>({ choices, draft, onChange, compact = false }: { compact?: boolean; choices: CourseChoice[]; draft: T; onChange: (draft: T) => void }) {
  return <label className={styles.wide}><span>수업</span><select aria-label="로드맵 수업 선택" onChange={(event) => {
    const selected = choices.find((choice) => choice.value === event.target.value);
    if (selected) onChange({ ...draft, courseId: selected.courseId, learningStageId: selected.learningStageId });
  }} value={draft.courseId ? choiceValue(draft) : ""}>
    {!draft.courseId && <option value="" disabled>{choices.length ? "수업 선택" : "등록된 수업 없음"}</option>}
    {draft.courseId && !choices.some((choice) => choice.value === choiceValue(draft)) && <option value={choiceValue(draft)}>현재 연결된 수업</option>}
    {choices.map((choice) => <option key={choice.value} value={choice.value}>{choice.label}</option>)}</select>{!compact && <small>시간표에 등록하면 학생의 수강 과정과 현재 수업에 함께 반영됩니다.</small>}</label>;
}
