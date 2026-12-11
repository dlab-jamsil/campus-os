import type { Student } from "../../entities/models";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import styles from "./StudentTable.module.css";

export function StudentTable({ rows, onSelect }: { rows: Student[]; onSelect: (student: Student) => void }) {
  if (rows.length === 0) {
    return <div className="empty-state">조건에 맞는 학생이 없습니다.</div>;
  }

  return (
    <div className={`student-table-shell ${styles.scope}`}>
      <div className="student-table" role="table" aria-label="학생 목록">
        <div className="student-table-head" role="row">
          <span>학생</span>
          <span>보호자 연락처</span>
          <span>현재 단계</span>
          <span>상태</span>
          <span>피드백</span>
          <span>최근 메모</span>
        </div>
        {rows.map((student) => (
          <button className="student-table-row" key={student.name} onClick={() => onSelect(student)} role="row" type="button">
            <strong className="student-identity-cell">{student.name}<small>{student.grade}</small></strong>
            <span>{student.guardians[0]}</span>
            <span>{student.stage}</span>
            <StatusBadge status={student.status} />
            <StatusBadge status={student.feedbackStatus} />
            <span className="student-note-cell" title={`${student.feedbackDate} · ${student.feedback}`}>
              {student.memo}
            </span>
          </button>
        ))}
      </div>
      <div className="student-table-footer">{rows.length}명 표시</div>
    </div>
  );
}
