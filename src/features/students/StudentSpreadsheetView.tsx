import { schoolGrade } from "../../entities/student/school-year";
import { StudentLink } from "../../entities/StudyLinks";
import { Search } from "lucide-react";
import type { StudentDetail, StudentDirectoryItem } from "../../entities/student/api/student-directory-mapper";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { IconButton } from "../../shared/ui/IconButton";
import { guardianRole } from "../../entities/guardian/guardian-display";
import styles from "./StudentSpreadsheetView.module.css";

type Props = {
  details: Record<string, StudentDetail>;
  error: Error | null;
  isLoading: boolean;
  onRetry: () => void;
  onSelect: (id: string) => void;
  rows: StudentDirectoryItem[];
};

const join = (values: (string | null | undefined)[], fallback = "-") => values.filter(Boolean).join(", ") || fallback;

export function StudentSpreadsheetView({ details, error, isLoading, onRetry, onSelect, rows }: Props) {
  return <div className={styles.region}>
    <div className={styles.guide} id="spreadsheet-copy-guide">
      <span>필요한 셀을 드래그한 뒤 <kbd>⌘ C</kbd> 또는 <kbd>Ctrl C</kbd>로 복사하세요.</span>
      {isLoading && <span role="status">상세 정보를 불러오는 중…</span>}
      {error && <span className={styles.error} role="alert">{rows.length === 0 ? "엑셀 모드 정보를 불러오지 못했습니다." : "일부 상세 정보를 불러오지 못했습니다."}<button onClick={onRetry} type="button">다시 불러오기</button></span>}
    </div>
    <div className={styles.shell} tabIndex={0} aria-describedby="spreadsheet-copy-guide">
      <table className={styles.table} aria-label="학생 정보 엑셀 모드">
        <thead><tr>
          <th scope="col">학생명</th><th scope="col">생년월일</th><th scope="col">학교</th><th scope="col">학년</th>
          <th scope="col">학생 연락처</th><th scope="col">학생 이메일</th><th scope="col">주소</th><th scope="col">보호자</th><th scope="col">보호자 연락처</th>
          <th scope="col">수강 반</th><th scope="col">과정</th><th scope="col">담당</th><th scope="col">현재 단계</th><th scope="col">상태</th><th scope="col">피드백</th><th scope="col">메모</th><th scope="col">열기</th>
        </tr></thead>
        <tbody>{rows.map((student) => {
          const detail = details[student.id];
          const guardians = detail?.guardians ?? [];
          return <tr key={student.id}>
            <th scope="row"><StudentLink id={student.id} name={student.name}/></th><td>{detail?.birthDate ?? "-"}</td><td>{detail?.schoolName ?? "-"}</td><td>{schoolGrade(detail?.grade ?? student.grade, detail?.status ?? student.status)}</td>
            <td>{detail?.phone ?? "-"}</td><td>{detail?.email ?? "-"}</td><td>{detail?.address ?? "-"}</td>
            <td>{detail ? join(guardians.map((item) => `${guardianRole(item)}${item.primary ? " (대표)" : ""}`), "보호자 미연결") : student.primaryGuardian ? student.primaryGuardian.relationshipLabel ?? "보호자" : "보호자 미연결"}</td>
            <td>{detail ? join(guardians.map((item) => item.phone), "-") : student.primaryGuardian?.phone ?? "-"}</td>
            <td>{join(student.enrollments.map((item) => item.className), "수강 없음")}</td><td>{join(student.enrollments.map((item) => item.courseName), "수강 없음")}</td>
            <td>{join(student.enrollments.map((item) => item.instructor?.name))}</td><td>{join(student.progresses.map((item) => item.stage?.name), "단계 미등록")}</td>
            <td><StatusBadge status={student.statusLabel} /></td><td>{student.feedbackStatusLabel}</td><td>{detail?.memo ?? student.latestMemo ?? "-"}</td>
            <td><IconButton label={`${student.name} 상세 열기`} onClick={() => onSelect(student.id)}><Search aria-hidden="true" size={16} /></IconButton></td>
          </tr>;
        })}</tbody>
      </table>
    </div>
  </div>;
}
