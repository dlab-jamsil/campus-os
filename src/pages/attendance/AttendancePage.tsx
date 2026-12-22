import { absenceConfirmation, absenceNames } from "../../entities/attendance/absence-confirmation";
import { Pencil } from "lucide-react";
import { CalendarPlus } from "lucide-react";
import { MonitorSmartphone } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import type { MakeupSelectionActions } from "../../entities/attendance/makeup-selection";
import { isAttendanceConflict, attendanceSaveFailureMessage, type AttendanceBatchResult } from "../../entities/attendance/api/attendance-repository";
import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import type { AttendanceRow, MakeupRow, PageProps } from "../../entities/models";
import { MakeupScheduleModal } from "../../features/attendance/MakeupScheduleModal";
import { AttendanceTable, attendanceSelectionKey } from "../../features/attendance/AttendanceTable";
import { AttendanceBulkBar } from "../../features/attendance/AttendanceBulkBar";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import { StatusBadge } from "../../shared/ui/StatusBadge";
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
  initialView?: "attendance" | "makeup";
  makeupRows: MakeupRow[];
  makeupSummary: { requestedCount: number; scheduledCount: number; completedCount: number };
  onDateChange: (date: string) => void;
  onOpenKiosk: () => void;
  onRetry: () => void;
  onSaveMakeup: (row: MakeupRow) => Promise<void>;
  onCheckout?: (row: AttendanceRow) => Promise<void>;
  onRetryNotice?: (row: AttendanceRow, deliveryId: string) => Promise<void>;
  onUpdateAttendance: (row: AttendanceRow, status: AttendanceRow["status"]) => Promise<void>;
  onUpdateAttendanceBatch: (rows: AttendanceRow[], status: AttendanceRow["status"]) => Promise<AttendanceBatchResult>;
  batchSaving: boolean;
  pendingKeys: string[];
  rows: AttendanceRow[];
  summary: AttendanceSummary;
};

export function AttendancePage({ onCheckout, onRetryNotice, canReadStudents, batchSaving, makeupSelection, date, error, initialDate, initialStatusFilter = "전체", initialView = "attendance", isLoading, makeupRows, makeupSummary, onDateChange, onOpenKiosk, onRetry, onSaveMakeup, onNotify, onUpdateAttendance, onUpdateAttendanceBatch, pendingKeys, query = "", rows, summary }: AttendancePageProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const changeDate = (next: string) => { if (!next) return; onDateChange(next); setSearchParams((current) => { const params = new URLSearchParams(current); params.set("date", next); return params; }); };
  const [view, setView] = useState<"attendance" | "makeup">(initialView);
  const [statusFilter, setStatusFilter] = useState(initialStatusFilter);
  const [timeFilter, setTimeFilter] = useState("전체");
  const requestedFilter = searchParams.get("makeupStatus");
  const makeupFilter = requestedFilter && ["연락 요청", "일정 필요", "예정", "완료", "전체"].includes(requestedFilter) ? requestedFilter : "진행 중";
  const setMakeupFilter = (status: string) => {
    const params = new URLSearchParams(searchParams);
    params.set("view", "makeup");
    if (status === "진행 중") params.delete("makeupStatus");
    else params.set("makeupStatus", status);
    setSearchParams(params, { replace: true });
  };
  const [advanceOpen, setAdvanceOpen] = useState(false);
  const [editingMakeup, setEditingMakeup] = useState<MakeupRow | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [batchError, setBatchError] = useState("");
  const confirm = useConfirmation();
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
  useEffect(() => setView(initialView), [initialView]);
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
    if (status === "결석" && !await confirm({
      title: `${targets.length}명을 결석으로 바꿀까요?`,
      description: `${absenceNames(targets, rows)}\n결석으로 바뀐 학생마다 보강 관리에 보강할 건이 만들어집니다.`,
      confirmLabel: "결석으로 바꾸기",
    })) return;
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
  const visibleMakeups = makeupRows.filter((row) => {
    const keyword = `${row.student} ${row.grade} ${row.course} ${row.teacher} ${row.reason} ${row.status}`.toLowerCase();
    const statusMatched = makeupFilter === "연락 요청" ? row.contactRequested : makeupFilter === "전체" || (makeupFilter === "진행 중" ? ["일정 필요", "예정"].includes(row.status) : row.status === makeupFilter);
    return (!normalizedQuery || keyword.includes(normalizedQuery)) && statusMatched;
  });
  const checkedCount = summary.totalCount ? summary.checkedCount : rows.filter((row) => row.status === "출석" || row.status === "지각").length;
  const lateCount = summary.totalCount ? summary.lateCount : rows.filter((row) => row.status === "지각").length;
  const waitingCount = summary.totalCount ? summary.notArrivedCount : rows.filter((row) => row.status === "미도착").length;
  const failedSmsCount = summary.totalCount ? summary.smsAttentionCount : rows.filter((row) => row.smsStatus === "발송 실패").length;
  const totalCount = summary.totalCount || rows.length;
  const pendingScheduleCount = makeupSummary.requestedCount || makeupRows.filter((row) => row.status === "일정 필요").length;
  const scheduledCount = makeupSummary.scheduledCount || makeupRows.filter((row) => row.status === "예정").length;
  const completedCount = makeupSummary.completedCount || makeupRows.filter((row) => row.status === "완료").length;
  const updateAttendance = async (id: string, status: AttendanceRow["status"]) => {
    const target = rows.find((row) => row.id === id);
    if (!target || isLoading || error) return false;
    if (status === "결석" && !await confirm(absenceConfirmation([target], date, rows))) return false;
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

  return (
    <section className={styles.page}>
      <div className={styles.viewTabs} role="tablist" aria-label="출결 메뉴">
        <button aria-selected={view === "attendance"} className={view === "attendance" ? styles.active : ""} onClick={() => setView("attendance")} role="tab" type="button">오늘 출결</button>
        <button aria-selected={view === "makeup"} className={view === "makeup" ? styles.active : ""} onClick={() => setView("makeup")} role="tab" type="button">보강 관리 <span>{pendingScheduleCount}</span></button>
      </div>
      {view === "attendance" ? (
        <>
          <div className={styles.commandBar}><div className={styles.dateControl}><button className={date === getKoreaDateTimeParts().date ? styles.active : ""} onClick={() => changeDate(getKoreaDateTimeParts().date)} type="button">오늘</button><input aria-label="출결 날짜" onChange={(event) => changeDate(event.target.value)} type="date" value={date} /></div><IconButton label="태블릿 모드 열기" onClick={onOpenKiosk} type="button"><MonitorSmartphone aria-hidden="true" size={18} /></IconButton></div>
          <div className={styles.summary} aria-label="오늘 출결 요약"><div><span>출석 확인</span><strong>{checkedCount}/{totalCount}명</strong></div><div><span>지각</span><strong>{lateCount}명</strong></div><div><span>미도착</span><strong>{waitingCount}명</strong></div><div><span>알림 확인</span><strong>{failedSmsCount}건</strong></div></div>

          <article className={`section-panel ${styles.tablePanel}`}>
            <div className={styles.toolbar}>
              <label><span>수업 시간</span><select onChange={(event) => setTimeFilter(event.target.value)} value={timeFilter}><option>전체</option>{[...new Set(rows.map((row) => row.scheduledAt))].map((time) => <option key={time}>{time}</option>)}</select></label>
              <label><span>출결 상태</span><select aria-label="출결 상태 필터" onChange={(event) => setStatusFilter(event.target.value)} value={statusFilter}>{["전체", "미도착·지각", "출석", "지각", "미도착", "결석"].map((status) => <option key={status}>{status}</option>)}</select></label><span>{visibleRows.length}명 표시</span><button className="ghost-button" onClick={() => setAdvanceOpen(true)} type="button">미리 보강 등록</button>
            </div>
            {error ? <div className={styles.queryState} role="alert"><strong>출결을 불러오지 못했습니다.</strong><span>{error.message}</span><button onClick={onRetry} type="button">다시 시도</button></div> : isLoading ? <LoadingSkeleton label="출결 명단을 불러오는 중" rows={7} variant="table" /> : visibleRows.length === 0 ? <div className={styles.queryState} role="status">선택한 날짜에 출결 대상이 없습니다.</div> : <AttendanceTable onCheckout={checkout} onRetryNotice={retryNotice} canReadStudents={canReadStudents} rows={visibleRows} pendingKeys={pendingKeys} selectedIds={selectedIds} onChange={updateAttendance} onSelect={selectRows} onOpenMakeup={(source) => { const makeup = makeupRows.find(row => row.attendanceId === source.id || row.enrollmentId === source.enrollmentId && row.studentId === source.studentId && row.absentDate === date); if (makeup) setEditingMakeup(makeup); else { setView("makeup"); onRetry(); } }} />}
          </article>
          {batchError && <div className={styles.queryState} role="alert"><span>{batchError}</span><button disabled={batchSaving || isLoading} onClick={onRetry} type="button">최신 명단 불러오기</button></div>}
          <AttendanceBulkBar count={selectedRows.length} onApply={(status) => void applyToSelected(status)} onClear={() => setSelectedIds(new Set())} saving={batchSaving} disabled={isLoading || Boolean(error)} />
        </>
      ) : (
        <>
          <div className={styles.makeupSummary} aria-label="보강 현황"><div><span>일정 필요</span><strong>{pendingScheduleCount}건</strong></div><div><span>예정</span><strong>{scheduledCount}건</strong></div><div><span>완료</span><strong>{completedCount}건</strong></div></div>
          <article className={`section-panel ${styles.makeupTablePanel}`}>
            <div className={styles.toolbar}><div className={styles.filterTabs}>{["진행 중", ...(makeupFilter === "연락 요청" || makeupRows.some(row => row.contactRequested) ? ["연락 요청"] : []), "일정 필요", "예정", "완료", "전체"].map((status) => <button className={makeupFilter === status ? styles.active : ""} key={status} onClick={() => setMakeupFilter(status)} type="button">{status}</button>)}</div><span>{visibleMakeups.length}건 표시</span></div>
            <div className={styles.makeupTableShell}><div className={styles.makeupTable} role="table" aria-label="보강 관리 목록"><div className={styles.makeupTableHead} role="row"><span>학생</span><span>결석 수업</span><span>결석일/사유</span><span>보강 일정</span><span>담당</span><span>상태</span><span>보호자 안내</span><span /></div>{visibleMakeups.map((row) => <div className={styles.makeupTableRow} key={row.id} role="row"><div><strong>{row.student}</strong><span>{row.grade}</span></div><span title={row.course}>{row.course}</span><div><span>{row.absentDate}</span><small>{row.reason}</small></div><span>{row.contactRequested ? <StatusBadge status="연락 요청" tone="warn" /> : row.scheduledDate === "-" ? "미정" : `${row.scheduledDate} ${row.scheduledTime}`}</span><span>{row.teacher}</span><StatusBadge status={row.status} /><StatusBadge status={row.notice} /><div className={styles.rowActions}>{row.status !== "완료" && row.status !== "보강 안 함" && <IconButton label={row.status === "일정 필요" ? "일정 잡기" : "일정 수정"} onClick={() => setEditingMakeup(row)} type="button">{row.status === "일정 필요" ? <CalendarPlus aria-hidden="true" size={17} /> : <Pencil aria-hidden="true" size={17} />}</IconButton>}{row.status === "일정 필요" && <button onClick={async () => { if (await runAsyncAction(() => onSaveMakeup({ ...row, status: "보강 안 함", notice: "해당 없음" }), onNotify)) onNotify(`${row.student} 보강을 진행하지 않는 것으로 처리했습니다`); }} type="button">보강 안 함</button>}{row.status === "예정" && <button onClick={async () => { if (await runAsyncAction(() => onSaveMakeup({ ...row, status: "완료" }), onNotify)) onNotify(`${row.student} 보강을 완료 처리했습니다`); }} type="button">완료</button>}</div></div>)}</div></div>
          </article>
        </>
      )}
      {(editingMakeup || advanceOpen) && <MakeupScheduleModal actions={makeupSelection} makeup={editingMakeup ?? undefined} sourceDate={editingMakeup?.absentDate ?? date} onClose={() => { setEditingMakeup(null); setAdvanceOpen(false); }} onSaved={onNotify} />}
    </section>
  );
}
