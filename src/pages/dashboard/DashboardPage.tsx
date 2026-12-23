import { SessionLink } from "../../entities/StudyLinks";
import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import type { AdminDashboard } from "../../entities/dashboard/api/dashboard-repository";
import type { ContactCompletionResult, ContactTaskCompletionInput } from "../../entities/contact-task/api/contact-task-repository";
import type { ContactTaskHistory } from "../../entities/contact-task/contact-task";
import type { AttendanceRow, MakeupRow, PageId } from "../../entities/models";
import type { AcademicSemester } from "../../entities/schedule/api/schedule-repository";
import { ContactPanel, ScheduleChangePanel } from "../../features/dashboard/admin/FollowUpPanels";
import { SemesterLine } from "../../features/dashboard/SemesterLine";
import { LoadingSkeleton } from "../../shared/ui/LoadingSkeleton";
import styles from "./DashboardPage.module.css";

type DashboardNavigation = (page: PageId, options?: { search?: string }) => void;
type TodayClass = NonNullable<AdminDashboard["classes"]>[number];
type SlotStatus = "ongoing" | "upcoming" | "ended" | "unknown";
type ScheduleSlot = { key: string; start: string; end: string; status: SlotStatus; classes: TodayClass[] };

const slotStatusLabels: Record<SlotStatus, string> = { ongoing: "진행 중", upcoming: "예정", ended: "종료", unknown: "" };
const dayTimeSegment = /^[월화수목금토일]\s*\d{1,2}:\d{2}$/;

type DashboardPageProps = {
  messageAction: ReactNode;
  secondaryPanel: ReactNode;
  announcementPanel: ReactNode;
  attendance: { date: string; isLoading: boolean; isRefreshing: boolean; error: Error | null; makeupError: Error | null; makeups: MakeupRow[]; rows: AttendanceRow[]; retry: () => void };
  canManageAttendance: boolean;
  dashboard: AdminDashboard | null;
  dashboardError: ReactNode;
  now: { date: string; time: string };
  onCompleteContact: (input: ContactTaskCompletionInput) => Promise<ContactCompletionResult>;
  onLoadContactHistory?: (taskId: string, signal?: AbortSignal) => Promise<ContactTaskHistory>;
  onNavigate: DashboardNavigation;
  onRevealGuardianPhone: (studentId: string) => Promise<string | null>;
  operationPanel: ReactNode;
  semester?: AcademicSemester;
  todaySchedulePath?: string;
  /** 관리자 작품 확인 대기 목록. 조립 화면이 권한을 확인한 뒤 전달한다. */
  worksReview?: ReactNode;
};

export function DashboardPage({ announcementPanel, messageAction, secondaryPanel, attendance, canManageAttendance, dashboard, dashboardError, now, onCompleteContact, onLoadContactHistory, onNavigate, onRevealGuardianPhone, operationPanel, semester, todaySchedulePath, worksReview }: DashboardPageProps) {
  const sameDay = Boolean(dashboard && attendance.date === dashboard.date);
  const attendanceSearch = dashboard ? `?date=${encodeURIComponent(dashboard.date)}&status=${encodeURIComponent("미도착·지각")}` : "";

  return <section className={styles.dashboard}>
    <div className={styles.overview}>
      {semester && <SemesterLine semester={semester} today={dashboard?.date ?? now.date} />}
      {dashboard
        ? <AttendanceSummary canManageAttendance={canManageAttendance} dashboard={dashboard} onNavigate={onNavigate} />
        : dashboardError ?? <LoadingSkeleton label="운영 현황을 불러오는 중" rows={4} />}
    </div>
    <section className={styles.workArea}>
      <div className={styles.mainColumn}>
        {dashboard && <ArrivalBand canManageAttendance={canManageAttendance} dashboard={dashboard} now={now} onNavigate={onNavigate} />}
        {operationPanel}
        {dashboard && <ContactPanel messageAction={messageAction} canManageAttendance={canManageAttendance} error={attendance.error} isRefreshing={attendance.isRefreshing} onComplete={onCompleteContact} onLoadHistory={onLoadContactHistory} onRetry={attendance.retry} isLoading={attendance.isLoading || !sameDay} now={dashboard.date === now.date ? now.time : "23:59"} onOpenAttendance={() => onNavigate("attendance", { search: attendanceSearch })} onRevealPhone={onRevealGuardianPhone} rows={sameDay ? attendance.rows : []} />}
        {worksReview}
      </div>
      <div className={styles.railColumn}>
        {dashboard && (dashboard.classes || todaySchedulePath) && <TodaySchedule now={now} dashboard={dashboard} todaySchedulePath={todaySchedulePath} />}
        {announcementPanel}
        {dashboard && <ScheduleChangePanel canManageAttendance={canManageAttendance} error={attendance.makeupError} onRetry={attendance.retry} isLoading={attendance.isLoading} makeups={attendance.makeups} onOpenMakeups={() => onNavigate("attendance", { search: "?view=makeup" })} today={dashboard.date} />}
        {!dashboard && messageAction}
        {secondaryPanel}
      </div>
    </section>
  </section>;
}

const minutesBetween = (from: string, to: string) => (Number(to.slice(0, 2)) * 60 + Number(to.slice(3, 5))) - (Number(from.slice(0, 2)) * 60 + Number(from.slice(3, 5)));

function arrivalText(dashboard: AdminDashboard, now: { date: string; time: string }) {
  const slots = dashboard.classes ? groupBySlot(dashboard.classes, dashboard.date, now) : [];
  if (!dashboard.classes) return { lead: "오늘 수업", detail: "시간표에서 확인하세요." };
  if (slots.length === 0) return { lead: "오늘 예정된 수업이 없습니다", detail: "" };
  if (dashboard.date !== now.date) return { lead: `수업 ${dashboard.classes.length}개`, detail: `${slots[0].start}부터` };
  const ongoing = slots.find((slot) => slot.status === "ongoing");
  const next = slots.find((slot) => slot.status === "upcoming");
  const nextText = next ? `다음 ${next.start} · ${next.classes.length}개 반 · ${minutesBetween(now.time, next.start)}분 후` : "이후 수업 없음";
  if (ongoing) return { lead: `${ongoing.start}–${ongoing.end} 수업 중 · ${ongoing.classes.length}개 반`, detail: nextText };
  if (next) return { lead: `다음 수업 ${next.start} · ${next.classes.length}개 반`, detail: `${minutesBetween(now.time, next.start)}분 후 시작` };
  return { lead: "오늘 수업이 모두 끝났습니다", detail: `수업 ${dashboard.classes.length}개` };
}

function ArrivalBand({ canManageAttendance, dashboard, now, onNavigate }: { canManageAttendance: boolean; dashboard: AdminDashboard; now: { date: string; time: string }; onNavigate: DashboardNavigation }) {
  const { lead, detail } = arrivalText(dashboard, now);
  return <section className={styles.arrival} aria-label="지금과 다음 수업">
    <p><strong>{lead}</strong>{detail && <span>{detail}</span>}</p>
    {canManageAttendance && <button onClick={() => onNavigate("attendance", { search: `?date=${encodeURIComponent(dashboard.date)}` })} type="button">출결 열기</button>}
  </section>;
}

function AttendanceSummary({ canManageAttendance, dashboard, onNavigate }: { canManageAttendance: boolean; dashboard: AdminDashboard; onNavigate: DashboardNavigation }) {
  const dateQuery = `date=${encodeURIComponent(dashboard.date)}`;
  const waiting = dashboard.notArrivedCount + dashboard.lateCount;
  const figures = [
    { label: "출결 확인", value: dashboard.checkedAttendanceCount, unit: `/${dashboard.rosterCount}명`, search: `?${dateQuery}` },
    { label: "미도착 · 지각", value: waiting, unit: "명", search: `?${dateQuery}&status=${encodeURIComponent("미도착·지각")}`, attention: waiting > 0 },
    { label: "진행 중 보강", value: dashboard.pendingMakeupCount, unit: "건", search: "?view=makeup&makeupStatus=진행%20중" },
  ];
  return <section className={styles.figures} aria-label={`${dashboard.date} 운영 현황`}>
    {figures.map(({ label, value, unit, search, attention }) => {
      const content = <><span>{label}</span><strong>{value}<small>{unit}</small></strong></>;
      return canManageAttendance
        ? <button data-attention={attention || undefined} key={label} onClick={() => onNavigate("attendance", { search })} type="button">{content}</button>
        : <div data-attention={attention || undefined} key={label}>{content}</div>;
    })}
  </section>;
}

function TodaySchedule({ dashboard, now, todaySchedulePath }: { dashboard: AdminDashboard; now: { date: string; time: string }; todaySchedulePath?: string }) {
  const [showEnded, setShowEnded] = useState(false);
  const slots = dashboard.classes ? groupBySlot(dashboard.classes, dashboard.date, now) : [];
  const endedSlots = slots.filter((slot) => slot.status === "ended");
  const endedClassCount = endedSlots.reduce((count, slot) => count + slot.classes.length, 0);
  const visibleSlots = showEnded ? slots : slots.filter((slot) => slot.status !== "ended");

  return <section className={styles.agenda} aria-labelledby="admin-today-schedule">
    <header>
      <h2 id="admin-today-schedule">오늘 시간표</h2>
      <time dateTime={dashboard.date}>{dashboard.date}</time>
      {dashboard.classes && dashboard.classes.length > 0 && <span className={styles.classTotal}>수업 {dashboard.classes.length}개</span>}
      {todaySchedulePath && <Link className={styles.scheduleLink} to={todaySchedulePath}>시간표 보기</Link>}
    </header>
    {dashboard.classes && (dashboard.classes.length === 0 ? <p className={styles.empty}>오늘 예정된 수업이 없습니다.</p> : <>
      {endedSlots.length > 0 && <button aria-expanded={showEnded} className={styles.endedToggle} onClick={() => setShowEnded((value) => !value)} type="button">
        {showEnded ? "종료된 시간대 접기" : `종료된 시간대 ${endedSlots.length}개 · 수업 ${endedClassCount}개 보기`}
      </button>}
      {visibleSlots.length === 0 ? <p className={styles.empty}>오늘 수업이 모두 끝났습니다.</p> : <ol aria-label="오늘 시간표" className={styles.slots}>
        {visibleSlots.map((slot) => <li className={styles.slot} data-status={slot.status} key={slot.key}>
          <div className={styles.slotHeading}>
            <strong><time>{slot.start}</time>–<time>{slot.end}</time></strong>
            {slot.status !== "unknown" && <span className={styles.slotStatus}>{slotStatusLabels[slot.status]}</span>}
            <span className={styles.slotCount}>{slot.classes.length}개</span>
          </div>
          <ul className={styles.slotClasses}>
            {slot.classes.map((item) => {
              const { title, detail } = splitClassName(item.className);
              return <li key={item.sessionId}>
                <span className={styles.classLabel}><SessionLink id={String(item.sessionId)}><b>{title}</b>{detail && <span>{detail}</span>}</SessionLink></span>
                <span className={styles.room} data-empty={item.room ? undefined : "true"}><span className="sr-only">강의실 </span>{item.room || "미정"}</span>
              </li>;
            })}
          </ul>
        </li>)}
      </ol>}
    </>)}
  </section>;
}

function groupBySlot(classes: TodayClass[], date: string, now: { date: string; time: string }): ScheduleSlot[] {
  const slots = new Map<string, ScheduleSlot>();
  [...classes].sort((left, right) => left.startsAt.localeCompare(right.startsAt) || left.endsAt.localeCompare(right.endsAt)).forEach((item) => {
    const start = item.startsAt.slice(0, 5);
    const end = item.endsAt.slice(0, 5);
    const key = `${start}-${end}`;
    const status: SlotStatus = date !== now.date ? "unknown" : end <= now.time ? "ended" : start <= now.time ? "ongoing" : "upcoming";
    const slot = slots.get(key) ?? { key, start, end, status, classes: [] };
    slot.classes.push(item);
    slots.set(key, slot);
  });
  return [...slots.values()];
}

// 반 이름의 `토 10:00` 같은 요일·시각 조각은 시간대 머리말과 겹치므로 숨긴다.
function splitClassName(name: string) {
  const parts = name.split("·").map((part) => part.trim()).filter(Boolean);
  const kept = parts.filter((part) => !dayTimeSegment.test(part));
  if (kept.length === parts.length || kept.length === 0) return { title: name, detail: "" };
  return { title: kept[0], detail: kept.slice(1).join(" · ") };
}
