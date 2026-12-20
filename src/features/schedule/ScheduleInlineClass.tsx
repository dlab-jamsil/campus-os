import type { SessionExceptionInput } from "../../entities/schedule/api/session-exception-repository";
import { useEffect, useState } from "react";
import type { CourseDefinition, LearningProgram } from "../../entities/models";
import type { CreateScheduleClassInput, ScheduleClass } from "../../entities/schedule/api/schedule-repository";
import type { ScheduleBoardSlotPreset } from "../../entities/schedule/schedule-board-model";
import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { CourseNodeSelect, courseChoices } from "./CourseNodeSelect";
import type { ClassClosureCommands } from "./ScheduleClassClosure";
import styles from "./ScheduleInlineClass.module.css";

export type SlotPreset = ScheduleBoardSlotPreset & { instructorId: string | null; room?: string };
export type BoardEditorCommands = {
  changeException: (input: SessionExceptionInput) => Promise<unknown>;
  reload: () => void;
  semesterId: string; semesterStart?: string;
  courses: CourseDefinition[];
  programs: LearningProgram[];
  pending: boolean;
  instructors: Array<{ id: string; name: string }>;
  createClass: (input: CreateScheduleClassInput) => Promise<unknown>;
  loadClass: (id: string) => Promise<ScheduleClass>;
  updateClass: (input: ScheduleClass) => Promise<unknown>;
  onRename: (classId: string) => void;
  onAdvanced: (value: ScheduleClass) => void;
  /** 반 폐강 확인과 실행. 관리자 편집 패널에서만 제공한다. */
  closure?: ClassClosureCommands;
};
type Props = { commands: BoardEditorCommands; preset: SlotPreset; classId?: string; onClose: () => void; onCancel?: () => void };

export function ScheduleInlineClass(props: Props) {
  const { commands, classId, onClose } = props;
  const [loaded, setLoaded] = useState<ScheduleClass>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!classId) return;
    let current = true;
    setError("");
    setLoaded(undefined);
    commands.loadClass(classId).then((value) => { if (current) setLoaded(value); })
      .catch((cause: unknown) => { if (current) setError(cause instanceof Error ? cause.message : "수업을 불러오지 못했습니다."); });
    return () => { current = false; };
  }, [classId, commands.loadClass, attempt]);
  if (classId && !loaded) return <div className={styles.form}>
    {error ? <><span role="alert">{error}</span><button onClick={() => setAttempt(attempt + 1)} type="button">다시 시도</button></> : <span role="status">수업을 불러오는 중…</span>}
    <button onClick={onClose} type="button">취소</button>
  </div>;
  return <ClassFields {...props} loaded={loaded} onReload={() => setAttempt(attempt + 1)} />;
}

function ClassFields({ commands, preset, loaded, onClose, onCancel, onReload }: Props & { loaded?: ScheduleClass; onReload: () => void }) {
  const choices = courseChoices(commands.courses, commands.programs, loaded);
  const [initial] = useState<CreateScheduleClassInput>(() => loaded ?? {
    dayOfWeek: preset.dayOfWeek, startTime: preset.startTime, instructorId: preset.instructorId,
    semesterId: commands.semesterId, courseId: choices[0]?.courseId ?? "",
    learningStageId: choices[0]?.learningStageId ?? null, name: "", room: preset.room ?? "",
  });
  const [draft, setDraft] = useState(initial);
  const dirty = initial.curriculumNodeId !== draft.curriculumNodeId || initial.name !== draft.name || initial.room !== draft.room || initial.instructorId !== draft.instructorId
    || initial.courseId !== draft.courseId || initial.learningStageId !== draft.learningStageId;
  const { confirmDiscard } = useUnsavedChanges(dirty);
  const feedback = useActionFeedback();
  const valid = dirty && draft.name.trim() && draft.courseId && !commands.pending;
  const save = () => {
    if (!valid) return;
    void feedback.run(async () => {
      if (loaded) await commands.updateClass({ ...loaded, ...draft });
      else await commands.createClass(draft);
      onClose();
    });
  };
  return <form className={styles.form} aria-label={loaded ? "학기 수업 편집" : "학기 수업 추가"}
    onKeyDown={(event) => { if (event.key === "Escape" && !commands.pending) { event.preventDefault(); event.stopPropagation(); confirmDiscard(onCancel ?? onClose); } }}
    onSubmit={(event) => { event.preventDefault(); save(); }}>
    <strong>{loaded ? "학기 수업 편집" : "학기 수업 추가"}</strong>
    <fieldset disabled={commands.pending}>
      <label><span>반 이름</span><input autoFocus required maxLength={120} value={draft.name}
        onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label>
      <CourseNodeSelect choices={choices} draft={draft} onChange={setDraft} />
      <label><span>강의실</span><input maxLength={80} value={draft.room} onChange={(event) => setDraft({ ...draft, room: event.target.value })} /></label>
      <label><span>담당 강사</span><select value={draft.instructorId ?? ""} onChange={(event) => setDraft({ ...draft, instructorId: event.target.value || null })}>
        <option value="">미배정</option>
        {draft.instructorId && !commands.instructors.some((instructor) => instructor.id === draft.instructorId) && <option value={draft.instructorId}>현재 담당 강사</option>}
        {commands.instructors.map((instructor) => <option key={instructor.id} value={instructor.id}>{instructor.name}</option>)}
      </select></label>
    </fieldset>
    <p className={styles.scope}>학기 반의 기본 정보에 적용됩니다. 날짜별 회차 변경은 포함하지 않습니다.</p>
    {feedback.notice}
    {loaded && feedback.notice && <button className="ghost-button" type="button" onClick={() => confirmDiscard(onReload)}>최신 반 불러오기</button>}
    <div className={styles.actions}>
      <button className="ghost-button" disabled={commands.pending} type="button" onClick={() => confirmDiscard(onCancel ?? onClose)}>취소</button>
      <button className="primary-button" disabled={!valid} type="submit">{commands.pending ? "저장 중" : loaded ? "학기 반 저장" : "학기 반 추가"}</button>
    </div>
    {loaded && <div className={styles.more}>
      <button disabled={commands.pending} type="button" onClick={() => confirmDiscard(() => { onClose(); commands.onAdvanced(loaded); })}>전체 설정 및 삭제</button>
    </div>}
  </form>;
}
