import type { StudentLabeler } from "../../entities/student/student-label";
import { ChevronDown } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { SessionLink } from "../../entities/StudyLinks";
import { Link } from "react-router-dom";
import { Fragment, useCallback, useState } from "react";
import type { AttendanceRow } from "../../entities/models";
import { StatusBadge } from "../../shared/ui/StatusBadge";
import { AttendanceStatusButtons } from "./AttendanceStatusButtons";
import { PlannedAbsencePanel, plannedAbsenceFocusId, type PlannedAbsenceActions } from "./PlannedAbsencePanel";
import { canPlanAbsence } from "../../entities/attendance/planned-absence";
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

const noticeKinds = { ARRIVAL: "등원", LATE: "지각", ABSENCE: "결석", DEPARTURE: "하원" };
const noticeStates = { PENDING: "대기", SENDING: "발송 중", SENT: "발송 완료", FAILED: "발송 실패", UNKNOWN: "결과 미확정", SKIPPED: "발송 안 함", CANCELED: "취소" };

export function AttendanceTable({ onNotice, date, today, plannedAbsence, labelStudent, onCheckout, onRetryNotice, canReadStudents, rows, pendingKeys, selectedIds, onChange, onSelect, onOpenMakeup }: {
  date: string;
  today: string;
  onNotice?: (message: string) => void;
  /** 출결 변경 권한이 있을 때만 전달한다. */
  plannedAbsence?: PlannedAbsenceActions;
  onCheckout?: (row: AttendanceRow) => void;
  onRetryNotice?: (row: AttendanceRow, id: string, label: string) => void;
  onOpenMakeup?: (row: AttendanceRow) => void;
  canReadStudents: boolean;
  labelStudent: StudentLabeler;
  rows: AttendanceRow[];
  pendingKeys: string[];
  selectedIds: ReadonlySet<string>;
  onChange: (id: string, status: AttendanceRow["status"]) => Promise<unknown>;
  onSelect: (ids: string[], selected: boolean) => void;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [errorKeys, setErrorKeys] = useState<ReadonlySet<string>>(() => new Set());
  const trackError = useCallback((key: string, hasError: boolean) => setErrorKeys((current) => {
    if (current.has(key) === hasError) return current;
    const next = new Set(current);
    if (hasError) next.add(key); else next.delete(key);
    return next;
  }), []);
  const groups = groupAttendanceRows(rows);
  const allIds = rows.map(attendanceSelectionKey);
  const selectedCount = allIds.filter((id) => selectedIds.has(id)).length;
  const futureDate = date > today;
  // 다가올 수업의 개별 결석은 저장하지 않는다. 결석으로 저장하면 보강과 결석 알림이 미리 생긴다.
  const changeStatus = (row: AttendanceRow, status: AttendanceRow["status"]) => {
    if (status !== "결석" || !futureDate) { void onChange(row.id, status); return; }
    if (plannedAbsence && (row.plannedAbsence || canPlanAbsence(date, today, row.status))) {
      setExpandedId(attendanceSelectionKey(row));
      requestAnimationFrame(() => document.getElementById(plannedAbsenceFocusId(row))?.focus());
      return;
    }
    onNotice?.(row.status === "미도착"
      ? "다가올 수업은 결석으로 저장하지 않아요. 결석 예정을 등록할 권한이 있는 계정에서 기록해 주세요."
      : `다가올 수업은 결석으로 저장하지 않아요. 이미 ${row.status}으로 기록된 수업이라 결석 예정도 등록할 수 없어요.`);
  };
  return <div className={styles.shell}><table className={styles.table} aria-label="오늘 수업 출결">
    <thead><tr>
      <th className={styles.select} scope="col"><SelectionCheckbox checked={selectedCount > 0 && selectedCount === allIds.length} indeterminate={selectedCount > 0} label="표시된 학생 모두 선택" onChange={(checked) => onSelect(allIds, checked)} /></th>
      <th scope="col">학생</th><th scope="col">출결</th><th scope="col">확인 시각</th><th scope="col">보호자</th><th scope="col">알림</th>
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
            <strong>{group.scheduledAt}</strong><span className={styles.groupCourse}><SessionLink id={group.rows[0].sessionId}>{group.course}</SessionLink></span><span className={styles.groupTeacher}>{group.teacher}</span>
            <span className={styles.groupCount}>출석 {checked}/{group.rows.length}명{waiting.length > 0 && <> · 미도착 {waiting.length}명</>}</span>
            {waiting.length > 0 && <button className={styles.groupAction} onClick={() => onSelect(waiting.map(attendanceSelectionKey), true)} type="button">미도착 {waiting.length}명 선택</button>}
          </div></th>
        </tr>
        {group.rows.map((row) => {
          const pending = isAttendancePending(row, pendingKeys);
          const notices = [row.attendanceNotice, row.departureNotice].map(notice => {
            if (!notice) return null;
            const label = noticeKinds[notice.kind];
            const id = notice.deliveryId;
            return <div className={styles.notice} key={notice.kind}>
              <span>{label} {noticeStates[notice.status]}</span>
              {notice.status === "FAILED" && id && onRetryNotice && <button type="button" disabled={pending}
                aria-label={labelStudent(row).text + " " + label + " 다시 보내기"} onClick={() => onRetryNotice(row, id, label)}>다시 보내기</button>}
            </div>;
          });
          const hasNotices = row.attendanceNotice || row.departureNotice;
          // 출결이 처음 저장되면 row.id가 바뀌므로 수강·회차 키로 펼침 상태와 입력을 유지한다.
          const rowKey = attendanceSelectionKey(row);
          const expanded = expandedId === rowKey;
          const canRegister = canPlanAbsence(date, today, row.status);
          // 데스크톱 표는 열에 이미 보이는 정보를 상세에서 반복하지 않는다. 상세에만 있는 작업이 있을 때만 펼침 버튼을 둔다.
          const detailOnly = Boolean((plannedAbsence && (row.plannedAbsence || canRegister || errorKeys.has(rowKey))) || (row.status === "결석" && onOpenMakeup));
          const selected = selectedIds.has(attendanceSelectionKey(row));
          return <Fragment key={rowKey}><tr className={styles.row} data-selected={selected || undefined}>
            <td className={styles.select}><SelectionCheckbox checked={selected} label={`${labelStudent(row).text} 선택`} onChange={(next) => onSelect([attendanceSelectionKey(row)], next)} /></td>
            <th scope="row" className={styles.student}><div className={styles.studentCell}><div className={styles.studentName}><strong>{canReadStudents && row.studentId ? <Link className={styles.profileLink} to={`/students?student=${encodeURIComponent(row.studentId)}&view=profile`} aria-label={labelStudent(row).text}>{row.student}</Link> : row.student}</strong><span className={styles.studentDetail}>{labelStudent(row).detail}</span>{row.plannedAbsence && <span className={styles.planned}><StatusBadge status="결석 예정" /><span className={styles.plannedReason}>{row.plannedAbsence.reason}</span></span>}</div><IconButton plain className={styles.expand} data-detail-actions={detailOnly || undefined} aria-expanded={expanded} aria-controls={`attendance-detail-${rowKey}`} label={`${labelStudent(row).text} 출결 상세`} onClick={() => setExpandedId(expanded ? null : rowKey)}><ChevronDown size={18} aria-hidden="true" /></IconButton></div></th>

            <td className={styles.status}><AttendanceStatusButtons checkedOut={!!row.checkedOutAt} disabled={pending} label={`${labelStudent(row).text} 출결 상태`} onChange={(status) => changeStatus(row, status)} value={row.status} />
              {row.checkedOutAt ? <div className={styles.checkout}>하원 {row.checkedOutAt}</div> :
                row.canCheckout && onCheckout && <button className={styles.checkout} type="button" disabled={pending}
                  aria-label={labelStudent(row).text + " 하원 처리"} onClick={() => onCheckout(row)}>하원 처리</button>}
            </td>
            <td><time>{row.checkedAt}</time><br /><span>{inputSourceLabel(row)}</span></td><td>{row.guardian}</td><td>{hasNotices ? notices : <StatusBadge status={row.smsStatus} />}</td>
          </tr><tr className={styles.detailRow} data-detail-actions={detailOnly || undefined} hidden={!expanded} id={`attendance-detail-${rowKey}`}><td colSpan={6}><dl className={styles.detailFacts}><div><dt>수업</dt><dd>{row.scheduledAt} · {row.course}</dd></div><div><dt>확인 시각</dt><dd>{row.checkedAt}</dd></div><div><dt>입력 경로</dt><dd>{inputSourceLabel(row)}</dd></div><div><dt>보호자</dt><dd>{row.guardian}</dd></div><div><dt>알림</dt><dd>{hasNotices ? notices : row.smsStatus}</dd></div></dl><p className={styles.detailFacts}>알림 발송 결과와 관계없이 출결은 저장됩니다.</p>{row.status === "결석" && onOpenMakeup && <button className="ghost-button" onClick={() => onOpenMakeup(row)} type="button">보강 후보 보기</button>}{plannedAbsence && <PlannedAbsencePanel onErrorChange={(hasError) => trackError(rowKey, hasError)} actions={plannedAbsence} canRegister={canRegister} futureDate={futureDate} pending={pending} row={row} studentLabel={labelStudent(row).text} />}</td></tr></Fragment>;
        })}
      </tbody>;
    })}
  </table></div>;
}
