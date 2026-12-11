import { Link } from "react-router-dom";
import { Fragment, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { AttendanceRow } from "../../entities/models";
import { IconButton } from "../../shared/ui/IconButton";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { AttendanceStatusButtons } from "./AttendanceStatusButtons";
import { SelectionCheckbox } from "./SelectionCheckbox";
import styles from "./AttendanceTable.module.css";

type AttendanceGroup = { key: string; scheduledAt: string; course: string; teacher: string; rows: AttendanceRow[] };

const groupKey = (row: AttendanceRow) => row.sessionId ?? `${row.scheduledAt}|${row.course}|${row.teacher}`;

export function groupAttendanceRows(rows: AttendanceRow[]): AttendanceGroup[] {
  const groups = new Map<string, AttendanceGroup>();
  for (const row of rows) {
    const key = groupKey(row);
    const group = groups.get(key) ?? { key, scheduledAt: row.scheduledAt, course: row.course, teacher: row.teacher, rows: [] };
    group.rows.push(row);
    groups.set(key, group);
  }
  return [...groups.values()].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt) || a.course.localeCompare(b.course, "ko"));
}

const inputSourceLabel = (row: AttendanceRow) => row.inputSource === "KIOSK" ? "키오스크" : row.inputSource === "INSTRUCTOR" ? "강사" : row.inputSource === "OPERATOR" ? "운영자" : row.inputSource === "UNKNOWN" ? "확인 필요" : "기록 없음";

export const attendanceSelectionKey = (row: AttendanceRow) => row.enrollmentId && row.sessionId ? `${row.enrollmentId}:${row.sessionId}` : row.id;

export const isAttendancePending = (row: AttendanceRow, pendingKeys: string[]) =>
  Boolean(row.enrollmentId && row.sessionId && pendingKeys.includes(`${row.enrollmentId}:${row.sessionId}`));

export function AttendanceTable({ canReadStudents, rows, pendingKeys, selectedIds, onChange, onSelect, onOpenMakeup }: {
  onOpenMakeup?: (row: AttendanceRow) => void;
  canReadStudents: boolean;
  rows: AttendanceRow[];
  pendingKeys: string[];
  selectedIds: ReadonlySet<string>;
  onChange: (id: string, status: AttendanceRow["status"]) => Promise<unknown>;
  onSelect: (ids: string[], selected: boolean) => void;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const groups = groupAttendanceRows(rows);
  const allIds = rows.map(attendanceSelectionKey);
  const selectedCount = allIds.filter((id) => selectedIds.has(id)).length;
  return <div className={styles.shell}><table className={styles.table} aria-label="오늘 수업 출결">
    <thead><tr>
      <th className={styles.select} scope="col"><SelectionCheckbox checked={selectedCount > 0 && selectedCount === allIds.length} indeterminate={selectedCount > 0} label="표시된 학생 모두 선택" onChange={(checked) => onSelect(allIds, checked)} /></th>
      <th scope="col">학생</th><th scope="col">출결</th><th scope="col">확인 시각</th><th scope="col">보호자</th><th scope="col">문자</th>
    </tr></thead>
    {groups.map((group) => {
      const ids = group.rows.map(attendanceSelectionKey);
      const groupSelected = ids.filter((id) => selectedIds.has(id)).length;
      const checked = group.rows.filter((row) => row.status === "출석" || row.status === "지각").length;
      const waiting = group.rows.filter((row) => row.status === "미도착");
      const groupLabel = `${group.scheduledAt} ${group.course}`;
      return <tbody aria-label={groupLabel} className={styles.group} key={group.key}>
        <tr className={styles.groupRow}>
          <td className={styles.select}><SelectionCheckbox checked={groupSelected === ids.length} indeterminate={groupSelected > 0} label={`${groupLabel} 학생 모두 선택`} onChange={(next) => onSelect(ids, next)} /></td>
          <th colSpan={5} scope="rowgroup"><div className={styles.groupHeader}>
            <strong>{group.scheduledAt}</strong><span className={styles.groupCourse}>{group.course}</span><span className={styles.groupTeacher}>{group.teacher}</span>
            <span className={styles.groupCount}>출석 {checked}/{group.rows.length}명{waiting.length > 0 && <> · 미도착 {waiting.length}명</>}</span>
            {waiting.length > 0 && <button className={styles.groupAction} onClick={() => onSelect(waiting.map(attendanceSelectionKey), true)} type="button">미도착 {waiting.length}명 선택</button>}
          </div></th>
        </tr>
        {group.rows.map((row) => {
          const pending = isAttendancePending(row, pendingKeys);
          const expanded = expandedId === row.id;
          const selected = selectedIds.has(attendanceSelectionKey(row));
          return <Fragment key={row.id}><tr className={styles.row} data-selected={selected || undefined}>
            <td className={styles.select}><SelectionCheckbox checked={selected} label={`${row.student} 선택`} onChange={(next) => onSelect([attendanceSelectionKey(row)], next)} /></td>
            <th scope="row" className={styles.student}><div><strong>{canReadStudents && row.studentId ? <Link className={styles.profileLink} to={`/students?student=${encodeURIComponent(row.studentId)}&view=profile`}>{row.student}</Link> : row.student}</strong><span>{row.grade}</span></div><IconButton className={styles.expand} aria-expanded={expanded} aria-controls={`attendance-detail-${row.id}`} label={`${row.student} 출결 상세`} onClick={() => setExpandedId(expanded ? null : row.id)}>{expanded ? <ChevronUp aria-hidden="true" size={16} /> : <ChevronDown aria-hidden="true" size={16} />}</IconButton></th>

            <td className={styles.status}><AttendanceStatusButtons disabled={pending} label={`${row.student} 출결 상태`} onChange={(status) => void onChange(row.id, status)} value={row.status} /></td>
            <td><time>{row.checkedAt}</time><br /><span>{inputSourceLabel(row)}</span></td><td>{row.guardian}</td><td><StatusBadge status={row.smsStatus} /></td>
          </tr><tr className={styles.detailRow} hidden={!expanded} id={`attendance-detail-${row.id}`}><td colSpan={6}><dl><div><dt>수업</dt><dd>{row.scheduledAt} · {row.course}</dd></div><div><dt>확인 시각</dt><dd>{row.checkedAt}</dd></div><div><dt>입력 경로</dt><dd>{inputSourceLabel(row)}</dd></div><div><dt>보호자</dt><dd>{row.guardian}</dd></div><div><dt>문자</dt><dd>{row.smsStatus}</dd></div></dl><p>문자 발송 결과와 관계없이 출결은 저장됩니다.</p>{row.status === "결석" && onOpenMakeup && <button className="ghost-button" onClick={() => onOpenMakeup(row)} type="button">보강 후보 보기</button>}</td></tr></Fragment>;
        })}
      </tbody>;
    })}
  </table></div>;
}
