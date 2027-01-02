import { StatusBadge } from "../../shared/ui/StatusBadge";
import { schoolGrade } from "../../entities/student/school-year";
import { StudentLink } from "../../entities/StudyLinks";
import { Search } from "lucide-react";
import type { StudentDirectoryItem } from "../../entities/student/api/student-directory-mapper";
import { IconButton } from "../../shared/ui/IconButton";
import styles from "./StudentSpreadsheetView.module.css";

type Props = {
  error: Error | null;
  isLoading: boolean;
  onRetry: () => void;
  onSelect: (id: string) => void;
  rows: StudentDirectoryItem[];
};

const join = (values: (string | null | undefined)[], fallback = "-") => values.filter(Boolean).join(", ") || fallback;

const studentColumns = ["학생명", "학교명", "학년", "보호자 연락처", "수업 시간", "담당 선생님", "수강 반", "결제 연락처", "학생 연락처", "학생 이메일", "스크래치 아이디", "깃허브 주소", "비고"] as const;
function studentValues(student: StudentDirectoryItem): Record<typeof studentColumns[number], string> {
  return {
    학생명: student.name, 학교명: student.schoolName || "-", 학년: schoolGrade(student.grade, student.status),
    "보호자 연락처": student.primaryGuardian?.phone ?? "-",
    "수업 시간": join(student.enrollments.flatMap(item => item.classTimes)),
    "담당 선생님": join(student.enrollments.map(item => item.instructor?.name)),
    "수강 반": join(student.enrollments.map(item => item.className), "수강 없음"),
    "결제 연락처": student.paymentPhone || "-", "학생 연락처": student.phone || "-", "학생 이메일": student.email || "-",
    "스크래치 아이디": student.scratchId || "-", "깃허브 주소": student.githubUrl || "-", 비고: student.memo || "-",
  };
}

export function StudentSpreadsheetView({ error, isLoading, onRetry, onSelect, rows }: Props) {
  return <div className={styles.region}>
    <div className={styles.guide} id="spreadsheet-copy-guide">
      <span>필요한 셀을 드래그한 뒤 <kbd>⌘ C</kbd> 또는 <kbd>Ctrl C</kbd>로 복사하세요.</span>
      {isLoading && <span role="status">상세 정보를 불러오는 중…</span>}
      {error && <span className={styles.error} role="alert">학생 정보를 불러오지 못했습니다.<button onClick={onRetry} type="button">다시 불러오기</button></span>}
    </div>
    <div className={styles.shell} tabIndex={0} aria-describedby="spreadsheet-copy-guide">
      <table className={styles.table} aria-label="학생 정보 엑셀 모드">
        <thead><tr>
          {studentColumns.map(column => <th key={column} scope="col">{column}</th>)}<th scope="col">열기</th>
        </tr></thead>
        <tbody>{rows.map(student => {
          const values = studentValues(student);
          return <tr key={student.id}>
            <th scope="row"><StudentLink id={student.id} name={student.name}/>{student.status !== "active" && <StatusBadge status={student.statusLabel}/> }</th>
            {studentColumns.slice(1).map(column => <td key={column} title={values[column]}>{values[column]}</td>)}
            <td><IconButton label={`${student.name} 상세 열기`} onClick={() => onSelect(student.id)}><Search aria-hidden="true" size={16} /></IconButton></td>
          </tr>;
        })}</tbody>
      </table>
    </div>
  </div>;
}
