import { ScheduleClassClosure, type ClassClosureCommands } from "./ScheduleClassClosure";
import { PermanentDeleteButton } from "../../entities/deletion/ui/PermanentDeleteButton";
import { CourseNodeSelect, courseChoices } from "./CourseNodeSelect";
import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import { useState } from "react";
import type { CourseDefinition, LearningProgram } from "../../entities/models";
import type { AcademicSemester, CreateScheduleClassInput, CreateSemesterInput, DuplicateScheduleInput, ScheduleClass, UpdateScheduleClassInput } from "../../entities/schedule/api/schedule-repository";
import type { InstructorAccount } from "../../entities/teacher/api/instructor-repository";
import { Modal } from "../../shared/ui/Modal";
import { SemesterDates } from "./SemesterDates";
import styles from "./ScheduleManagementModals.module.css";

type DirectoryProps = { courses: CourseDefinition[]; instructors: InstructorAccount[]; programs: LearningProgram[]; semesters: AcademicSemester[] };
const weekdays: Array<{ value: CreateScheduleClassInput["dayOfWeek"]; label: string }> = [
  { value: "MONDAY", label: "월요일" }, { value: "TUESDAY", label: "화요일" }, { value: "WEDNESDAY", label: "수요일" },
  { value: "THURSDAY", label: "목요일" }, { value: "FRIDAY", label: "금요일" }, { value: "SATURDAY", label: "토요일" }, { value: "SUNDAY", label: "일요일" },
];

export function ScheduleSemesterCreateModal({ isPending, onClose, onSave }: {
  isPending: boolean; onClose: () => void; onSave: (input: CreateSemesterInput) => Promise<unknown>;
}) {
  const feedback = useActionFeedback();
  const [name, setName] = useState(""); const [startDate, setStartDate] = useState("");
  const [excludedDates, setExcludedDates] = useState<string[]>([]); const [memo, setMemo] = useState("");
  const input: CreateSemesterInput = { name, startDate, excludedDates, memo };
  return <Modal ariaLabel="새 학기 만들기" className={styles.modal} onClose={onClose} title="새 학기 만들기">
    <div className={styles.grid}>
      <label><span>학기 이름</span><input autoFocus onChange={(event) => setName(event.target.value)} placeholder="예: 2027 봄학기" value={name} /></label>
      <label><span>시작일</span><input onChange={(event) => setStartDate(event.target.value)} type="date" value={startDate} /></label>
      <div className={styles.wide}><SemesterDates startDate={startDate} excludedDates={excludedDates} onChange={setExcludedDates} /></div>
      <label className={styles.wide}><span>메모</span><textarea maxLength={500} onChange={(event) => setMemo(event.target.value)} rows={3} value={memo} /></label>
    </div>
    <p className={styles.note}>빈 학기를 먼저 만든 뒤 수업을 직접 추가하거나 기존 학기 시간표를 복제할 수 있습니다.</p>
    {feedback.notice}<div className={styles.actions}><button className="ghost-button" onClick={onClose} type="button">취소</button><button className="primary-button" disabled={!name.trim() || !startDate || isPending} onClick={() => { void feedback.run(() => onSave(input).then(onClose)); }} type="button">{isPending ? "생성 중" : "학기 만들기"}</button></div>
  </Modal>;
}

export function ScheduleClassCreateModal({ initialCourseId, courses, instructors, isPending, onClose, onSave, programs, selectedSemesterId, semesters }: DirectoryProps & {
  initialCourseId?: string; isPending: boolean; onClose: () => void; onSave: (input: CreateScheduleClassInput) => Promise<unknown>; selectedSemesterId: string;
}) {
  const feedback = useActionFeedback();
  const currentSemester = semesters.find((semester) => semester.id === selectedSemesterId) ?? semesters[0];
  const choices = courseChoices(courses, programs, initialCourseId ? { courseId: initialCourseId, learningStageId: null } : undefined);
  const firstChoice = choices.find(choice => choice.courseId === initialCourseId && !choice.learningStageId) ?? choices[0];
  const [draft, setDraft] = useState<CreateScheduleClassInput>({
    semesterId: currentSemester?.id ?? "", courseId: firstChoice?.courseId ?? "", learningStageId: firstChoice?.learningStageId ?? null, name: "",
    dayOfWeek: "SATURDAY", startTime: "10:00",
    instructorId: null, room: "",
  });
  const valid = draft.semesterId && draft.courseId && draft.name.trim() && Boolean(draft.startTime);
  return <Modal ariaLabel="새 수업 추가" className={styles.modal} onClose={onClose} title="새 수업 추가">
    <div className={styles.grid}>
      <label><span>학기</span><select onChange={(event) => setDraft({ ...draft, semesterId: event.target.value })} value={draft.semesterId}>{semesters.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <CourseNodeSelect choices={choices} draft={draft} onChange={setDraft} />
      <label className={styles.wide}><span>반 이름</span><input autoFocus onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="예: 토요 Python C1" value={draft.name} /></label>
      <label><span>요일</span><select onChange={(event) => setDraft({ ...draft, dayOfWeek: event.target.value as CreateScheduleClassInput["dayOfWeek"] })} value={draft.dayOfWeek}>{weekdays.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
      <label><span>시작 시각</span><input aria-invalid={!draft.startTime || undefined} aria-describedby={!draft.startTime ? "class-start-time-help" : undefined} onChange={(event) => setDraft({ ...draft, startTime: event.target.value })} type="time" value={draft.startTime} />{!draft.startTime && <small id="class-start-time-help">수업을 시작할 시각을 입력해 주세요.</small>}</label>
      <label><span>강사</span><select onChange={(event) => setDraft({ ...draft, instructorId: event.target.value || null })} value={draft.instructorId ?? ""}><option value="">미배정</option>{instructors.map((item) => <option key={item.id} value={item.id}>{item.displayName}</option>)}</select></label>
      <label><span>강의실</span><input onChange={(event) => setDraft({ ...draft, room: event.target.value })} value={draft.room} /></label>
    </div>
    {feedback.notice}<div className={styles.actions}><button className="ghost-button" onClick={onClose} type="button">취소</button><button className="primary-button" disabled={!valid || isPending} onClick={() => { void feedback.run(() => onSave(draft).then(onClose)); }} type="button">{isPending ? "추가 중" : "수업 추가"}</button></div>
  </Modal>;
}

export function ScheduleClassEditModal({ courses, instructors, closure, isPending, onClose, onSave, programs, scheduleClass, semesters }: DirectoryProps & {
  closure: ClassClosureCommands; isPending: boolean; onClose: () => void;
  onSave: (input: UpdateScheduleClassInput) => Promise<unknown>; scheduleClass: ScheduleClass;
}) {
  const feedback = useActionFeedback();
  const [draft, setDraft] = useState<UpdateScheduleClassInput>(scheduleClass);
  const [closing, setClosing] = useState(false);
  const choices = courseChoices(courses, programs, scheduleClass);
  const valid = draft.courseId && draft.name.trim() && Boolean(draft.startTime);
  return <Modal ariaLabel="수업 수정" className={styles.modal} onClose={onClose} dismissible={!closing} title="수업 수정"><PermanentDeleteButton input={{ target: "academicClass", id: scheduleClass.id }} name={scheduleClass.name} impact="반과 아직 진행하지 않은 예정 회차를 삭제합니다. 수강·출결·진행한 수업 등 이력이 있으면 삭제할 수 없습니다." onDeleted={onClose} />
    <div className={styles.grid}>
      <label><span>학기</span><select disabled value={draft.semesterId}>{semesters.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <CourseNodeSelect choices={choices} draft={draft} onChange={setDraft} />
      <label className={styles.wide}><span>반 이름</span><input autoFocus onChange={(event) => setDraft({ ...draft, name: event.target.value })} value={draft.name} /></label>
      <label><span>요일</span><select onChange={(event) => setDraft({ ...draft, dayOfWeek: event.target.value as CreateScheduleClassInput["dayOfWeek"] })} value={draft.dayOfWeek}>{weekdays.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
      <label><span>시작 시각</span><input aria-invalid={!draft.startTime || undefined} aria-describedby={!draft.startTime ? "class-start-time-help" : undefined} onChange={(event) => setDraft({ ...draft, startTime: event.target.value })} type="time" value={draft.startTime.slice(0, 5)} />{!draft.startTime && <small id="class-start-time-help">수업을 시작할 시각을 입력해 주세요.</small>}</label>
      <label><span>강사</span><select onChange={(event) => setDraft({ ...draft, instructorId: event.target.value || null })} value={draft.instructorId ?? ""}><option value="">미배정</option>{instructors.map((item) => <option key={item.id} value={item.id}>{item.displayName}</option>)}</select></label>
      <label><span>강의실</span><input onChange={(event) => setDraft({ ...draft, room: event.target.value })} value={draft.room} /></label>
    </div>
    {feedback.notice}
    <ScheduleClassClosure classId={scheduleClass.id} commands={closure} disabled={isPending} onClosed={onClose} onBusyChange={setClosing} />
    <div className={styles.actions}>
      <button className="ghost-button" disabled={closing} onClick={onClose} type="button">취소</button><button className="primary-button" disabled={!valid || isPending || closing} onClick={() => { void feedback.run(() => onSave(draft).then(onClose)); }} type="button">{isPending ? "저장 중" : "수정 저장"}</button>
    </div>
  </Modal>;
}

export function ScheduleDuplicateModal({ isPending, onClose, onSave, selectedSemesterId, semesters }: { isPending: boolean; onClose: () => void; onSave: (input: DuplicateScheduleInput) => Promise<unknown>; selectedSemesterId: string; semesters: AcademicSemester[] }) {
  const source = semesters.find((semester) => semester.id === selectedSemesterId) ?? semesters[0];
  const [sourceSemesterId, setSourceSemesterId] = useState(source?.id ?? "");
  const feedback = useActionFeedback();
  const [name, setName] = useState(""); const [startDate, setStartDate] = useState("");
  const [excludedDates, setExcludedDates] = useState<string[]>([]); const [memo, setMemo] = useState("");
  const input: DuplicateScheduleInput = { sourceSemesterId, target: { name, startDate, excludedDates, memo } };
  return <Modal ariaLabel="학기 시간표 복제" className={styles.modal} onClose={onClose} title="학기 시간표 복제">
    <div className={styles.grid}>
      <label className={styles.wide}><span>복제할 학기</span><select onChange={(event) => setSourceSemesterId(event.target.value)} value={sourceSemesterId}>{semesters.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <label><span>새 학기 이름</span><input autoFocus onChange={(event) => setName(event.target.value)} placeholder="예: 2027 봄학기" value={name} /></label>
      <label><span>새 학기 시작일</span><input onChange={(event) => setStartDate(event.target.value)} type="date" value={startDate} /></label>
      <div className={styles.wide}><SemesterDates startDate={startDate} excludedDates={excludedDates} onChange={setExcludedDates} /></div>
      <label className={styles.wide}><span>메모</span><textarea maxLength={500} onChange={(event) => setMemo(event.target.value)} rows={3} value={memo} /></label>
    </div>
    <p className={styles.note}>원본 학기의 반·강사·학생 배정을 새 학기로 복제합니다. 퇴원생, 철회한 수강 배정, 한 회차만 참여한 학생은 제외합니다. 학생 정보는 그대로 연결하며, 출결·피드백 기록은 복제하지 않습니다.</p>
    {feedback.notice}<div className={styles.actions}><button className="ghost-button" onClick={onClose} type="button">취소</button><button className="primary-button" disabled={!sourceSemesterId || !name.trim() || !startDate || isPending} onClick={() => { void feedback.run(() => onSave(input).then(onClose)); }} type="button">{isPending ? "복제 중" : "새 학기로 복제"}</button></div>
  </Modal>;
}
