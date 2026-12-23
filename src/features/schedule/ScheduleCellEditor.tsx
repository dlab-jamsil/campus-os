import { MessageSquareText } from "lucide-react";
import { useState } from "react";
import type { ClassStudentMemo, CourseDefinition, EditableScheduleCell } from "../../entities/models";
import { teachers } from "../../entities/teacher/config";
import { getKoreaDateTimeParts } from "../../shared/lib/korea-date";
import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { DraftModal, DraftCancelButton } from "../../shared/ui/DraftModal";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { formatScheduleStudents, resolveScheduleStudents } from "./lib/schedule-students";
import { runAsyncAction } from "../../shared/lib/async-action";

export function ScheduleCellEditor({ canEdit, canWriteRecords, courseCatalog, cell, classStudentMemos, onAddClassStudentMemo, onClose, onNotify, onSave }: {
  canEdit: boolean;
  canWriteRecords: boolean;
  courseCatalog: CourseDefinition[];
  cell: Omit<EditableScheduleCell, "originalTeacher">;
  classStudentMemos: ClassStudentMemo[];
  onAddClassStudentMemo: (memo: ClassStudentMemo) => Promise<void>;
  onClose: () => void;
  onNotify: (message: string) => void;
  onSave: (cell: EditableScheduleCell) => Promise<void>;
}) {
  const [tab, setTab] = useState<"class" | "student-memos">("class");
  const [selectedStudent, setSelectedStudent] = useState<{ name: string; grade: string } | null>(null);
  const [memoDraft, setMemoDraft] = useState("");
  const { confirmDiscard } = useUnsavedChanges(false);
  const selectStudent = (next: typeof selectedStudent) => {
    if (selectedStudent?.name === next?.name && selectedStudent?.grade === next?.grade) return;
    const apply = () => {
      setSelectedStudent(next);
      setMemoDraft("");
    };
    if (memoDraft) confirmDiscard(apply);
    else apply();
  };
  const [title, setTitle] = useState(cell.title === "미배정" ? courseCatalog[0]?.name ?? "미배정" : cell.title);
  const [teacher, setTeacher] = useState(cell.teacher);
  const [students, setStudents] = useState(cell.students === "수업 없음" ? "" : formatScheduleStudents(cell));
  const [status, setStatus] = useState<NonNullable<EditableScheduleCell["status"]>>(cell.status ?? (cell.title === "미배정" ? "미배정" : "정상"));
  const [note, setNote] = useState(cell.note ?? "");
  const classKey = `${cell.day}|${cell.time}|${cell.teacher}|${cell.title}`;
  const roster = resolveScheduleStudents(cell);
  const cellMemos = classStudentMemos.filter((memo) => memo.classKey === classKey);
  const selectedMemos = selectedStudent ? cellMemos.filter((memo) => memo.student === selectedStudent.name).sort((a, b) => b.date.localeCompare(a.date)) : [];
  const saveClass = async () => {
    const toneByStatus: Record<NonNullable<EditableScheduleCell["status"]>, string | undefined> = { 정상: undefined, 보강: "amber", 휴강: "rose", "시간 변경": "blue", 미배정: "empty" };
    const saved = await runAsyncAction(() => onSave({
      day: cell.day,
      time: cell.time,
      originalTeacher: cell.teacher,
      teacher,
      title: status === "미배정" ? "미배정" : title,
      students: status === "미배정" ? "수업 없음" : students.trim() || "배정 확인",
      note: note.trim() || undefined,
      tone: toneByStatus[status],
      status,
    }), onNotify);
    if (saved) onClose();
  };

  return (
    <DraftModal draft={{ title, teacher, students, status, note, memoDraft }} ariaLabel="선택한 시간표 칸 편집" className="schedule-cell-editor" eyebrow={canEdit ? "시간표 편집" : "담당 수업"} onClose={onClose} title={`${cell.day} · ${cell.time} · ${cell.teacher}`}>
      <div className="schedule-detail-tabs" role="tablist" aria-label="수업 상세 메뉴"><button aria-selected={tab === "class"} className={tab === "class" ? "active" : ""} onClick={() => setTab("class")} role="tab" type="button">수업 정보</button>{canWriteRecords && <button aria-selected={tab === "student-memos"} className={tab === "student-memos" ? "active" : ""} onClick={() => setTab("student-memos")} role="tab" type="button">학생 메모 <span>{cellMemos.length}</span></button>}</div>
      {tab === "class" ? <>
        <div className="editor-subheading"><strong>{cell.title}</strong><StatusBadge status={canEdit ? "편집 중" : cell.status ?? "정상"} /></div>
        <div className="schedule-editor-grid">
          <label><span>수업</span><select disabled={!canEdit} onChange={(event) => setTitle(event.target.value)} value={title}>{[...new Set([title, ...courseCatalog.filter((course) => course.status !== "보관됨").map((course) => course.name)])].map((course) => <option key={course}>{course}</option>)}</select></label>
          <label><span>강사</span><select disabled={!canEdit} onChange={(event) => setTeacher(event.target.value)} value={teacher}>{teachers.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label><span>학생/대상</span><input disabled={!canEdit} onChange={(event) => setStudents(event.target.value)} value={students} /></label>
          <label><span>상태</span><select disabled={!canEdit} onChange={(event) => setStatus(event.target.value as NonNullable<EditableScheduleCell["status"]>)} value={status}>{["정상", "보강", "휴강", "시간 변경", "미배정"].map((item) => <option key={item}>{item}</option>)}</select></label>
        </div>
        <label className="schedule-editor-memo"><span>수업 메모</span><textarea disabled={!canEdit} onChange={(event) => setNote(event.target.value)} rows={3} value={note} /></label>
        <div className="feedback-actions"><DraftCancelButton>닫기</DraftCancelButton>{canEdit && <button className="primary-button" onClick={() => memoDraft ? confirmDiscard(saveClass) : void saveClass()} type="button">수정 저장</button>}</div>
      </> : <div className="class-student-memo-workspace">
        {roster.length === 0 ? <div className="empty-state">등록된 학생이 없습니다.</div> : <>
          <div className="class-student-memo-list" aria-label="수업별 학생 메모">{roster.map((student) => { const memos = cellMemos.filter((memo) => memo.student === student.name).sort((a, b) => b.date.localeCompare(a.date)); const latest = memos[0]; return <button className="selected-row" aria-current={selectedStudent?.name === student.name ? "true" : undefined} key={`${student.name}-${student.grade}`} onClick={() => selectStudent(student)} type="button"><span className="student-memo-avatar">{student.name.slice(0, 1)}</span><div><strong>{student.name}</strong><span>{student.grade}학년 · {memos.length}건</span></div><p>{latest?.body ?? "아직 메모가 없습니다."}</p><em>{latest ? `${latest.date} · ${latest.teacher}` : "메모 추가"}</em></button>; })}</div>
          {!selectedStudent && <div className="student-memo-placeholder"><MessageSquareText size={26} /><strong>학생 메모</strong><span>선택된 학생 없음</span></div>}
          {selectedStudent && <section className="student-memo-detail"><div className="student-memo-detail-header"><div><strong>{selectedStudent.name}</strong><span>{selectedStudent.grade}학년 · 2026 가을학기</span></div><StatusBadge status={`${selectedMemos.length}건`} /></div><div className="student-memo-history">{selectedMemos.length === 0 ? <div className="empty-state">이 수업에서 남긴 메모가 없습니다.</div> : selectedMemos.map((memo) => <article key={memo.id}><div><time>{memo.date}</time><span>{memo.teacher}</span></div><p>{memo.body}</p></article>)}</div><div className="student-memo-compose"><textarea onChange={(event) => setMemoDraft(event.target.value)} placeholder="이번 수업에서 확인한 내용이나 다음 시간에 이어볼 내용을 남기세요." rows={4} value={memoDraft} /><div><button className="ghost-button" onClick={() => selectStudent(null)} type="button">닫기</button><button className="primary-button" disabled={!memoDraft.trim()} onClick={async () => { const memo: ClassStudentMemo = { id: `class-memo-${Date.now()}`, classKey, term: "2026 가을학기", student: selectedStudent.name, grade: selectedStudent.grade, course: cell.title, teacher: cell.teacher, date: getKoreaDateTimeParts().date, body: memoDraft.trim() }; if (await runAsyncAction(() => onAddClassStudentMemo(memo), onNotify)) setMemoDraft(""); }} type="button">메모 저장</button></div></div></section>}
        </>}
      </div>}
    </DraftModal>
  );
}
