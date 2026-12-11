import type { StudentLifecycle } from "./api/student-lifecycle-repository";
import { lifecycleActionLabels } from "./student-lifecycle-labels";

export type StudentHistoryEntry = { id: string; date: string; title: string; description?: string };

export function studentEnrollmentHistory(snapshot: StudentLifecycle | null): StudentHistoryEntry[] {
  if (!snapshot) return [];
  const entries: StudentHistoryEntry[] = snapshot.history.map(event => {
    const period = snapshot.periods.find(item => item.id === event.periodId);
    const kind = period?.kind === "PAUSE" ? "휴원" : period?.kind === "WITHDRAWAL" ? "퇴원" : "상태 변경";
    const title = event.action === "STARTED" ? kind : event.action === "SCHEDULED" ? `${kind} 예약` : lifecycleActionLabels[event.action];
    return { id: `event-${event.id}`, date: event.effectiveDate, title, description: event.action === "SCHEDULED" ? "예약 적용일 · 실제 적용 여부는 재원 상태에서 확인" : period?.reason ?? undefined };
  });
  for (const enrollment of snapshot.enrollments) {
    const source = snapshot.enrollments.find(item => item.id === enrollment.sourceEnrollmentId);
    entries.push({ id: `enrollment-${enrollment.id}`, date: enrollment.effectiveFrom, title: enrollment.sourceEnrollmentId ? "반 이동" : "수강 등록 · 합류", description: source ? `${source.className} → ${enrollment.className}` : enrollment.className });
    if (enrollment.effectiveTo) entries.push({ id: `end-${enrollment.id}`, date: enrollment.effectiveTo, title: "수강 종료 경계일", description: `${enrollment.className} · 이 날짜 전까지 수강` });
  }
  return entries.sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}
