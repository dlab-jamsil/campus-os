import { discardPrompts } from "../../../shared/ui/discardPrompts";
import { studentLabels } from "../../../entities/student/student-label";
import { absenceConfirmation } from "../../../entities/attendance/absence-confirmation";
import { useConfirmation } from "../../../shared/ui/useConfirmation";
import { IconButton } from "../../../shared/ui/IconButton";
import { useEffect, useRef, useState } from "react";
import { Pencil } from "lucide-react";
import type { AttendanceRow, ClassStudentMemo, ClassStudentMemoInput } from "../../../entities/models";
import { useUnsavedChanges } from "../../../shared/ui/useUnsavedChanges";
import { DraftModal } from "../../../shared/ui/DraftModal";
import { StatusBadge } from "../../../shared/ui/StatusBadge";
import { LoadingSkeleton } from "../../../shared/ui/LoadingSkeleton";
import styles from "./TeacherClassJournalModal.module.css";
import { runAsyncAction } from "../../../shared/lib/async-action";

export type { TeacherSession as TeacherClassItem } from "../../../entities/class-log/models";
import type { TeacherSession as TeacherClassItem } from "../../../entities/class-log/models";

type TeacherClassJournalModalProps = {
  attendanceRows: AttendanceRow[];
  attendanceError: Error | null;
  attendanceLoading: boolean;
  attendancePendingKeys: string[];
  canManageAttendance: boolean;
  classItem: TeacherClassItem;
  classStudentMemos: ClassStudentMemo[];
  date: string;
  onAddClassStudentMemo: (memo: ClassStudentMemoInput) => Promise<void>;
  onLoadClassStudentMemos: (context: Pick<ClassStudentMemo, "classKey" | "term" | "student" | "grade" | "course" | "teacher" | "date"> & { enrollmentId: string }) => Promise<void>;
  onClose: () => void;
  onNotify: (message: string) => void;
  onRetryAttendance: () => void;
  onSetClassAttendance: (row: AttendanceRow, status: AttendanceRow["status"]) => Promise<void>;
  teacher: string;
  weekLabel: string;
};

export function TeacherClassJournalModal({ attendanceError, attendanceLoading, attendancePendingKeys, attendanceRows, canManageAttendance, classItem, classStudentMemos, date, onAddClassStudentMemo, onClose, onLoadClassStudentMemos, onNotify, onRetryAttendance, onSetClassAttendance, teacher, weekLabel }: TeacherClassJournalModalProps) {
  const confirm = useConfirmation();
  const roster = [...attendanceRows, ...classItem.roster];
  const labelStudent = studentLabels(roster);
  const setAttendance = async (row: AttendanceRow, status: AttendanceRow["status"]) => {
    if (row.status === status) return;
    if (status === "결석") {
      if (!await confirm(absenceConfirmation([row], date, roster))) return;
    }
    await runAsyncAction(() => onSetClassAttendance(row, status), onNotify);
  };
  const [tab, setTab] = useState<"attendance" | "memo">("attendance");
  const [selectedStudent, setSelectedStudent] = useState<{ id: string; name: string; grade: string; original: string } | null>(null);
  const [draft, setDraft] = useState("");
  const dirty = !!selectedStudent && draft !== selectedStudent.original;
  const { confirmDiscard } = useUnsavedChanges(false);
  const selectStudent = (next: typeof selectedStudent) => {
    if (selectedStudent?.id === next?.id) return;
    const apply = () => {
      setSelectedStudent(next);
      setDraft(next?.original ?? "");
    };
    if (dirty) confirmDiscard(apply, next ? discardPrompts.changeStudent : discardPrompts.close);
    else apply();
  };
  const requestedMemoEnrollments = useRef(new Set<string>());
  const classKey = `토|${classItem.time}|${teacher}|${classItem.course}`;
  const classMemos = classStudentMemos.filter((memo) => memo.classKey === classKey).sort((a, b) => b.date.localeCompare(a.date));
  useEffect(() => {
    if (tab !== "memo") return;
    classItem.roster.forEach((student) => {
      const row = attendanceRows.find((item) => item.sessionId === classItem.id && item.studentId === student.id);
      if (!row?.enrollmentId || requestedMemoEnrollments.current.has(row.enrollmentId)) return;
      requestedMemoEnrollments.current.add(row.enrollmentId);
      void onLoadClassStudentMemos({ classKey, term: "2026 가을학기", student: student.name, grade: student.grade, course: classItem.course, teacher, date, enrollmentId: row.enrollmentId })
        .catch(() => requestedMemoEnrollments.current.delete(row.enrollmentId!));
    });
  }, [attendanceRows, classItem, classKey, date, onLoadClassStudentMemos, tab, teacher]);
  const saveMemo = async () => {
    if (!selectedStudent || !draft.trim()) return;
    const row = attendanceRows.find((item) => item.sessionId === classItem.id && item.studentId === selectedStudent.id);
    if (!row?.enrollmentId) { onNotify("이 회차의 수강 정보를 확인할 수 없습니다."); return; }
    const existing = classMemos.find((memo) => memo.enrollmentId === row.enrollmentId && memo.sessionId === classItem.id);
    if (!await runAsyncAction(() => onAddClassStudentMemo({ id: existing?.id ?? `teacher-memo-${Date.now()}`, classKey, term: "2026 가을학기", student: selectedStudent.name, grade: selectedStudent.grade, course: classItem.course, teacher, date, body: draft.trim(), enrollmentId: row.enrollmentId!, sessionId: classItem.id, version: existing?.version }), onNotify)) return;
    setDraft("");
    setSelectedStudent(null);
  };

  return (
    <DraftModal draft={dirty ? draft : null} ariaLabel={`${classItem.course} 수업 관리`} className={styles.modal} eyebrow={`${weekLabel} · ${classItem.time} · ${classItem.room}`} onClose={onClose} title={`${classItem.course} 수업 관리`}>
      <div className="schedule-detail-tabs" role="tablist" aria-label="수업 관리 메뉴">
        <button aria-selected={tab === "attendance"} className={tab === "attendance" ? "active" : ""} onClick={() => setTab("attendance")} role="tab" type="button">출결 체크</button>
        <button aria-selected={tab === "memo"} className={tab === "memo" ? "active" : ""} onClick={() => setTab("memo")} role="tab" type="button">학생 메모</button>
      </div>
      {tab === "attendance" ? (
        <div className={styles.attendanceList} aria-label="수강생 출결 직접 설정">
          <p>태블릿으로 등록하지 않은 학생은 여기에서 바로 상태를 설정할 수 있습니다.</p>
          <p>출결 저장과 문자 발송은 별도입니다. 문자 대기·실패 상태는 출결 저장을 취소하지 않습니다.</p>
          {attendanceError && <div className={styles.attendanceState} role="alert"><strong>출결 명단을 불러오지 못했습니다.</strong><button onClick={onRetryAttendance} type="button">다시 시도</button></div>}
          {!attendanceError && attendanceLoading && <LoadingSkeleton label="출결 명단을 불러오는 중" rows={4} variant="table" />}
          {classItem.roster.map((student) => {
            const attendanceRow = attendanceRows.find((row) => row.sessionId === classItem.id && row.studentId === student.id);
            const label = labelStudent(attendanceRow ?? student);
            const currentStatus = attendanceRow?.status ?? "미도착";
            const mutationPending = Boolean(attendanceRow?.enrollmentId && attendanceRow.sessionId && attendancePendingKeys.includes(`${attendanceRow.enrollmentId}:${attendanceRow.sessionId}`));
            return (
              <article key={student.id}>
                <div><strong>{student.name}</strong><span>{label.distinct ? label.detail : student.grade + "학년"}</span><StatusBadge status={currentStatus} /></div>
                <div>{(["출석", "지각", "미도착", "결석"] as AttendanceRow["status"][]).map((status) => <button aria-busy={mutationPending} aria-pressed={currentStatus === status} className={currentStatus === status ? styles.active : ""} disabled={!canManageAttendance || !attendanceRow || attendanceLoading || mutationPending} key={status} onClick={() => void setAttendance(attendanceRow!, status)} type="button">{status}</button>)}</div>
                {!attendanceLoading && !attendanceError && !attendanceRow && <small>이 회차의 출결 대상을 확인할 수 없습니다.</small>}
              </article>
            );
          })}
        </div>
      ) : (
        <>
          <div className={styles.journalTable} role="table" aria-label="수강생별 수업 기록">
            <div className={styles.journalHead} role="row"><span>학생</span><span>선택한 주차</span><span>최근 기록</span><span /></div>
            {classItem.roster.map((student) => {
              const row = attendanceRows.find((item) => item.sessionId === classItem.id && item.studentId === student.id);
              const memos = classMemos.filter((memo) => row?.enrollmentId && memo.enrollmentId === row.enrollmentId);
              const weekMemo = memos.find((memo) => memo.sessionId === classItem.id);
              const previousMemo = memos.find((memo) => memo.sessionId !== classItem.id);
              return (
                <div className={`${styles.journalRow} selected-row`} aria-current={selectedStudent?.id === student.id ? "true" : undefined} key={student.id} role="row">
                  <div><strong>{student.name}</strong><span>{student.grade}학년</span></div>
                  <p>{weekMemo?.body ?? "아직 기록이 없습니다."}</p>
                  <div>{previousMemo ? <><time>{previousMemo.date}</time><p>{previousMemo.body}</p></> : <span>이전 기록 없음</span>}</div>
                  <IconButton label={weekMemo ? "수정" : "메모"} disabled={!row?.enrollmentId} onClick={() => selectStudent({ ...student, original: weekMemo?.body ?? "" })} type="button"><Pencil aria-hidden="true" size={17} /></IconButton>
                </div>
              );
            })}
          </div>
          {selectedStudent && (
            <div className={styles.composer}>
              <div><strong>{selectedStudent.name}</strong><span>{weekLabel} 수업 기록</span></div>
              <textarea autoFocus onChange={(event) => setDraft(event.target.value)} placeholder="수업 중 관찰한 내용이나 다음 시간에 이어갈 내용을 남기세요." rows={4} value={draft} />
              <div><button className="ghost-button" onClick={() => selectStudent(null)} type="button">취소</button><button className="primary-button" disabled={!draft.trim()} onClick={saveMemo} type="button">저장</button></div>
            </div>
          )}
        </>
      )}
    </DraftModal>
  );
}
