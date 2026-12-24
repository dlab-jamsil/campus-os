import { IconButton } from "../../shared/ui/IconButton";
import { studentLabels } from "../../entities/student/student-label";
import { PageTabs, PageTabPanels } from "../../shared/ui/PageTabs";
import { absenceConfirmation } from "../../entities/attendance/absence-confirmation";
import { MakeupList } from "./MakeupList";
import { MonitorSmartphone } from "lucide-react";
import type { MakeupSelectionActions } from "../../entities/attendance/makeup-selection";
import { isAttendanceConflict, attendanceSaveFailureMessage, type AttendanceBatchResult } from "../../entities/attendance/api/attendance-repository";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { AttendanceRow, MakeupRow, PageProps } from "../../entities/models";
import { MakeupScheduleModal } from "../../features/attendance/MakeupScheduleModal";
import { AttendanceTable, attendanceSelectionKey } from "../../features/attendance/AttendanceTable";
import { AttendanceBulkBar } from "../../features/attendance/AttendanceBulkBar";
import type { PlannedAbsenceActions } from "../../features/attendance/PlannedAbsencePanel";
import { plannedAbsenceFailureMessage } from "../../entities/attendance/api/planned-absence-repository";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import { LoadingSkeleton } from "../../shared/ui/LoadingSkeleton";
import styles from "./AttendancePage.module.css";
import { runAsyncAction } from "../../shared/lib/async-action";
import { getKoreaDateTimeParts } from "../../shared/lib/korea-date";

type AttendanceSummary = {
  totalCount: number;
  checkedCount: number;
  lateCount: number;
  notArrivedCount: number;
  absentCount: number;
  smsAttentionCount: number;
};

type AttendancePageProps = Pick<PageProps, "onNotify" | "query"> & {
  makeupSelection: MakeupSelectionActions;
  canReadStudents: boolean;
  date: string;
  error: Error | null;
  isLoading: boolean;
  initialDate?: string;
  initialStatusFilter?: string;
  view?: "attendance" | "makeup";
  makeupRows: MakeupRow[];
  onDateChange: (date: string) => void;
  onOpenKiosk: () => void;
  onRetry: () => void;
  onSaveMakeup: (row: MakeupRow) => Promise<void>;
  onCheckout?: (row: AttendanceRow) => Promise<void>;
  onRetryNotice?: (row: AttendanceRow, deliveryId: string) => Promise<void>;
  onUpdateAttendance: (row: AttendanceRow, status: AttendanceRow["status"]) => Promise<void>;
  onUpdateAttendanceBatch: (rows: AttendanceRow[], status: AttendanceRow["status"]) => Promise<AttendanceBatchResult>;
  /** 출결 변경 권한이 있을 때만 전달한다. 서버도 같은 권한과 담당 범위를 확인한다. */
  plannedAbsence?: {
    register: (row: AttendanceRow, reason: string) => Promise<{ existing: boolean; refreshed: boolean }>;
    cancel: (row: AttendanceRow) => Promise<{ refreshed: boolean }>;
  };
  batchSaving: boolean;
  pendingKeys: string[];
  rows: AttendanceRow[];
  summary: AttendanceSummary;
};

export function AttendancePage({ plannedAbsence, onCheckout, onRetryNotice, canReadStudents, batchSaving, makeupSelection, date, error, initialDate, initialStatusFilter = "전체", view = "attendance", isLoading, makeupRows, onDateChange, onOpenKiosk, onRetry, onSaveMakeup, onNotify, onUpdateAttendance, onUpdateAttendanceBatch, pendingKeys, query = "", rows, summary }: AttendancePageProps) {
  const roster = [...rows, ...makeupRows];
  const labelStudent = studentLabels(roster);
  const [searchParams, setSearchParams] = useSearchParams();
  const changeDate = (next: string) => { if (!next) return; onDateChange(next); setSearchParams((current) => { const params = new URLSearchParams(current); params.set("date", next); return params; }); };
  const [statusFilter, setStatusFilter] = useState(initialStatusFilter);
  const [timeFilter, setTimeFilter] = useState("전체");
  const requestedFilter = searchParams.get("makeupStatus");
  const makeupFilter = requestedFilter && ["연락 요청", "일정 필요", "예정", "완료", "전체"].includes(requestedFilter) ? requestedFilter : "진행 중";
  const setView = (next: "attendance" | "makeup", status = makeupFilter) => {
    const params = new URLSearchParams(searchParams);
    if (next === "attendance") params.delete("view");
    else params.set("view", "makeup");
    if (next === "attendance" || status === "진행 중") params.delete("makeupStatus");
    else params.set("makeupStatus", status);
    setSearchParams(params, { replace: true });
  };
  const [advanceOpen, setAdvanceOpen] = useState(false);
  const [editingMakeup, setEditingMakeup] = useState<MakeupRow | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [batchError, setBatchError] = useState("");
  const confirm = useConfirmation();
  const today = getKoreaDateTimeParts().date;
  const lessonLabel = (row: AttendanceRow) => { const [, month, day] = date.split("-"); return `${row.course} · ${Number(month)}/${Number(day)} ${row.scheduledAt}`; };
  const staleNotice = " 명단을 새로 불러오지 못했어요. 페이지를 새로 고쳐 최신 명단을 확인해 주세요.";
  // 실패하면 사람이 읽을 수 있는 문장으로 reject해 패널이 입력을 그대로 두고 안내한다.
  const plannedAbsenceActions: PlannedAbsenceActions | undefined = plannedAbsence && {
    register: async (row, reason) => {
      let result: { existing: boolean; refreshed: boolean };
      try { result = await plannedAbsence.register(row, reason); } catch (cause) { throw new Error(plannedAbsenceFailureMessage(cause, "register")); }
      onNotify((result.existing ? `${labelStudent(row).text} 학생은 이미 결석 예정이 있어 그대로 두었어요.` : `${labelStudent(row).text} 학생의 결석 예정을 등록했어요.`) + (result.refreshed ? "" : staleNotice));
      return result;
    },
    cancel: async (row) => {
      if (!row.plannedAbsence) return false;
      if (!await confirm({ title: `${labelStudent(row).text} 학생의 결석 예정을 취소할까요?`, description: `${lessonLabel(row)}\n사유: ${row.plannedAbsence.reason}`, confirmLabel: "결석 예정 취소", cancelLabel: "그대로 두기", destructive: false })) return false;
      let refreshed: boolean;
      try { ({ refreshed } = await plannedAbsence.cancel(row)); } catch (cause) { throw new Error(plannedAbsenceFailureMessage(cause, "cancel")); }
      onNotify(`${labelStudent(row).text} 학생의 결석 예정을 취소했어요.` + (refreshed ? "" : staleNotice));
      return true;
    },
  };
  const checkout = onCheckout && (async (row: AttendanceRow) => {
    if (!await confirm({ title: row.student + " 학생을 하원 처리할까요?", description: "현재 시각이 기록되고 설정에 따라 보호자에게 하원 알림이 발송됩니다.", confirmLabel: "하원 처리" })) return;
    if (await runAsyncAction(() => onCheckout(row), onNotify)) onNotify(row.student + " 학생의 하원을 기록했습니다.");
  });
  const retryNotice = onRetryNotice && (async (row: AttendanceRow, id: string, label: string) => {
    if (!await confirm({ title: row.student + " 학생의 " + label + " 알림을 다시 보낼까요?", description: "실패한 알림 한 건을 다시 요청합니다.", confirmLabel: "다시 보내기" })) return;
    if (await runAsyncAction(() => onRetryNotice(row, id), onNotify)) onNotify("재발송을 요청했습니다.");
  });
  useEffect(() => { setSelectedIds(new Set()); setBatchError(""); }, [date]);
  useEffect(() => { if (initialDate) onDateChange(initialDate); }, [initialDate, onDateChange]);
  useEffect(() => setStatusFilter(initialStatusFilter), [initialStatusFilter]);
  const normalizedQuery = query.trim().toLowerCase();
  const visibleRows = rows.filter((row) => {
    const keyword = `${row.student} ${row.grade} ${row.course} ${row.teacher} ${row.status} ${row.guardian}`.toLowerCase();
    return (!normalizedQuery || keyword.includes(normalizedQuery)) && (statusFilter === "전체" || (statusFilter === "미도착·지각" ? row.status === "미도착" || row.status === "지각" : row.status === statusFilter)) && (timeFilter === "전체" || row.scheduledAt === timeFilter);
  });
  const selectedRows = visibleRows.filter((row) => selectedIds.has(attendanceSelectionKey(row)));
  const selectRows = (ids: string[], selected: boolean) => setSelectedIds((current) => {
    const next = new Set(current);
    ids.forEach((id) => selected ? next.add(id) : next.delete(id));
    return next;
  });
  const applyToSelected = async (status: AttendanceRow["status"]) => {
    if (batchSaving || isLoading || error) return;
    setBatchError("");
    const targets = selectedRows.filter((row) => row.status !== status);
    if (targets.length > 200) { setBatchError("한 번에 최대 200명까지 저장할 수 있습니다. 선택 인원을 줄여 주세요."); return; }
    if (targets.length === 0) { onNotify(`선택한 학생은 모두 이미 ${status}입니다.`); return; }
    if ((status === "결석" || status === "미도착") && targets.some(row => row.checkedOutAt)) {
      onNotify("하원한 학생을 선택에서 제외해 주세요.");
      return;
    }
    if (status === "결석" && date > today && plannedAbsence) {
      setBatchError("다가올 수업은 결석으로 저장하지 않아요. 학생 출결 상세에서 결석 예정을 등록해 주세요.");
      return;
    }
    if (status === "결석") {
      const sameSession = targets.every(row => row.sessionId === targets[0].sessionId);
      if (!await confirm(absenceConfirmation(targets, sameSession ? date : null, roster))) return;
    }
    let result: AttendanceBatchResult;
    try { result = await onUpdateAttendanceBatch(targets, status); } catch (cause) {
      if (isAttendanceConflict(cause)) setSelectedIds(new Set());
      setBatchError(attendanceSaveFailureMessage(cause));
      return;
    }
    setSelectedIds((current) => new Set([...current].filter((id) => !selectedRows.some((row) => attendanceSelectionKey(row) === id))));
    const unchanged = selectedRows.length - result.changedCount;
    onNotify(`${result.changedCount}명을 ${status}으로 저장했습니다.${unchanged > 0 ? ` 이미 ${status}인 ${unchanged}명은 그대로 두었습니다.` : ""}`);
  };
  const matches = makeupRows.filter(row =>
    [row.student, row.grade, row.course, row.teacher, row.reason, row.status].join(" ").toLowerCase().includes(normalizedQuery)
  );
  const groups = new Map([
    ["진행 중", matches.filter(row => row.status === "일정 필요" || row.status === "예정")],
    ["연락 요청", matches.filter(row => row.contactRequested)],
    ["일정 필요", matches.filter(row => row.status === "일정 필요")],
    ["예정", matches.filter(row => row.status === "예정")],
    ["완료", matches.filter(row => row.status === "완료")],
    ["전체", matches],
  ]);
  const pendingScheduleCount = makeupRows.filter(row => row.status === "일정 필요").length;
  const checkedCount = summary.totalCount ? summary.checkedCount : rows.filter((row) => row.status === "출석" || row.status === "지각").length;
  const lateCount = summary.totalCount ? summary.lateCount : rows.filter((row) => row.status === "지각").length;
  const waitingCount = summary.totalCount ? summary.notArrivedCount : rows.filter((row) => row.status === "미도착").length;
  const failedSmsCount = summary.totalCount ? summary.smsAttentionCount : rows.filter((row) => row.smsStatus === "발송 실패").length;
  const totalCount = summary.totalCount || rows.length;
  const updateAttendance = async (id: string, status: AttendanceRow["status"]) => {
    const target = rows.find((row) => row.id === id);
    if (!target || isLoading || error) return false;
    if (status === "결석" && !await confirm(absenceConfirmation([target], date, roster))) return false;
    setBatchError("");
    return runAsyncAction(async () => {
      try { await onUpdateAttendance(target, status); } catch (cause) {
        if (isAttendanceConflict(cause)) {
          setSelectedIds(new Set());
          setBatchError(attendanceSaveFailureMessage(cause));
        }
        throw cause;
      }
    }, onNotify);
  };

  const tabs = {
    id: "attendance", value: view,
    options: [
      { value: "attendance", label: "오늘 출결" },
      { value: "makeup", label: "보강 관리", ariaLabel: `보강 관리, 일정 필요 ${pendingScheduleCount}건`, count: pendingScheduleCount },
    ],
  } as const;

  return (
    <section className={styles.page}>
      <PageTabs {...tabs} ariaLabel="출결 메뉴" onChange={next => setView(next)} />
      <PageTabPanels {...tabs} className={styles.panel}>
      {view === "attendance" ? (
        <>
          <div className={styles.commandBar}><div className={styles.dateControl}><button className={date === getKoreaDateTimeParts().date ? styles.active : ""} onClick={() => changeDate(getKoreaDateTimeParts().date)} type="button">오늘</button><input aria-label="출결 날짜" onChange={(event) => changeDate(event.target.value)} type="date" value={date} /></div><IconButton label="태블릿 모드 열기" onClick={onOpenKiosk} type="button"><MonitorSmartphone aria-hidden="true" size={18} /></IconButton></div>
          <div className={styles.summary} aria-label="오늘 출결 요약"><div><span>출석 확인</span><strong>{checkedCount}/{totalCount}명</strong></div><div><span>지각</span><strong>{lateCount}명</strong></div><div><span>미도착</span><strong>{waitingCount}명</strong></div><div><span>문자 확인 필요</span><strong>{failedSmsCount}건</strong></div></div>

          <article className={`section-panel ${styles.tablePanel}`}>
            <div className={styles.toolbar}>
              <label><span>수업 시간</span><select onChange={(event) => setTimeFilter(event.target.value)} value={timeFilter}><option>전체</option>{[...new Set(rows.map((row) => row.scheduledAt))].map((time) => <option key={time}>{time}</option>)}</select></label>
              <label><span>출결 상태</span><select aria-label="출결 상태 필터" onChange={(event) => setStatusFilter(event.target.value)} value={statusFilter}>{["전체", "미도착·지각", "출석", "지각", "미도착", "결석"].map((status) => <option key={status}>{status}</option>)}</select></label><span>{visibleRows.length}명 표시</span><button className="ghost-button" onClick={() => setAdvanceOpen(true)} type="button">미리 보강 등록</button>
            </div>
            {error ? <div className={styles.queryState} role="alert"><strong>출결을 불러오지 못했습니다.</strong><span>{error.message}</span><button onClick={onRetry} type="button">다시 시도</button></div> : isLoading ? <LoadingSkeleton label="출결 명단을 불러오는 중" rows={7} variant="table" /> : visibleRows.length === 0 ? <div className={styles.queryState} role="status">선택한 날짜에 출결 대상이 없습니다.</div> : <AttendanceTable onNotice={onNotify} date={date} today={today} plannedAbsence={plannedAbsenceActions} labelStudent={labelStudent} onCheckout={checkout} onRetryNotice={retryNotice} canReadStudents={canReadStudents} rows={visibleRows} pendingKeys={pendingKeys} selectedIds={selectedIds} onChange={updateAttendance} onSelect={selectRows} onOpenMakeup={(source) => { const makeup = makeupRows.find(row => row.attendanceId === source.id || row.enrollmentId === source.enrollmentId && row.studentId === source.studentId && row.absentDate === date); if (makeup) setEditingMakeup(makeup); else { setView("makeup"); onRetry(); } }} />}
          </article>
          {batchError && <div className={styles.queryState} role="alert"><span>{batchError}</span><button disabled={batchSaving || isLoading} onClick={onRetry} type="button">최신 명단 불러오기</button></div>}
          <AttendanceBulkBar count={selectedRows.length} onApply={(status) => void applyToSelected(status)} onClear={() => setSelectedIds(new Set())} saving={batchSaving} disabled={isLoading || Boolean(error)} />
        </>
      ) : (
        <MakeupList labelStudent={labelStudent} groups={groups} filter={makeupFilter} onFilter={(status) => setView("makeup", status)}
          onEdit={setEditingMakeup} onSave={onSaveMakeup} onNotify={onNotify} />
      )}
      </PageTabPanels>
      {(editingMakeup || advanceOpen) && <MakeupScheduleModal studentLabel={editingMakeup ? labelStudent(editingMakeup).text : undefined} actions={makeupSelection} makeup={editingMakeup ?? undefined} sourceDate={editingMakeup?.absentDate ?? date} onClose={() => { setEditingMakeup(null); setAdvanceOpen(false); }} onSaved={onNotify} />}
    </section>
  );
}
