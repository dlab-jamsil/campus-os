import { createRoot } from "react-dom/client";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { ConfirmationProvider } from "../../../src/shared/ui/useConfirmation";
import { UnsavedChangesProvider } from "../../../src/shared/ui/useUnsavedChanges";
import { TeacherClassJournalModal } from "../../../src/features/dashboard/attendance/TeacherClassJournalModal";
import { ScheduleCellEditor } from "../../../src/features/schedule/ScheduleCellEditor";

export function mount(journal: boolean) {
  const roster = ["학생 A", "학생 B"].map((name, i) => ({ id: String(i + 1), name, grade: "3" }));
  const common = { time: "10:00", roster, teacher: "강사", date: "2026-10-10" };
  const props = { classStudentMemos: [], onClose() {}, onNotify() {}, async onAddClassStudentMemo() {} };
  const editor = journal
    ? <TeacherClassJournalModal {...props} teacher={common.teacher} date={common.date} weekLabel="1주차"
        classItem={{ ...common, id: "s", classId: "c", course: "코딩", room: "A", startsAt: "", endsAt: "" }}
        attendanceRows={roster.map(({ id, name, grade }) => ({
          id, studentId: id, enrollmentId: id, sessionId: "s", student: name, grade, teacher: common.teacher,
          course: "코딩", scheduledAt: "", checkedAt: "", status: "미도착", guardian: "", smsStatus: "대기", version: 1, inputSource: null,
        }))}
        attendanceError={null} attendanceLoading={false} attendancePendingKeys={[]} canManageAttendance={false}
        onLoadClassStudentMemos={async () => {}} onRetryAttendance={() => {}} onSetClassAttendance={async () => {}} />
    : <ScheduleCellEditor {...props} canEdit canWriteRecords courseCatalog={[]} onSave={async () => {}}
        cell={{ ...common, title: "코딩", day: "토", students: "학생 A, 학생 B" }} />;
  const element = <UnsavedChangesProvider><ConfirmationProvider>{editor}</ConfirmationProvider></UnsavedChangesProvider>;
  createRoot(document.body.appendChild(document.createElement("div"))).render(
    <RouterProvider router={createMemoryRouter([{ path: "/", element }])} />,
  );
}
