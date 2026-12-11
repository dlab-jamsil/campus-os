import type { ScheduleSession } from "../entities/schedule/api/schedule-mapper";

const dayLabels: Record<string, string> = { MONDAY: "월", TUESDAY: "화", WEDNESDAY: "수", THURSDAY: "목", FRIDAY: "금", SATURDAY: "토", SUNDAY: "일" };
const dayOrder = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"];

export type CounselingClassOption = { id: number; label: string; description?: string };

/** 현재 학기 정규 수업을 반 단위로 모아 요일·시간·강사로 찾을 수 있는 전환 후보를 만든다. */
export function counselingClassOptions(sessions: ScheduleSession[]): CounselingClassOption[] {
  const byClass = new Map<string, ScheduleSession>();
  for (const session of sessions) if (!byClass.has(session.classId)) byClass.set(session.classId, session);
  return [...byClass.values()]
    .map((session) => {
      const slot = session.classSlot;
      const when = slot ? `${dayLabels[slot.dayOfWeek] ?? ""}요일 ${slot.startsAt.slice(0, 5)}~${slot.endsAt.slice(0, 5)}` : "";
      const description = [when, session.instructor?.name ? `${session.instructor.name} 강사` : "강사 미배정", slot?.room].filter(Boolean).join(" · ");
      return { id: Number(session.classId), label: `${session.className} · ${session.courseName}`, description, order: slot ? `${dayOrder.indexOf(slot.dayOfWeek)}${slot.startsAt}` : "9" };
    })
    .sort((left, right) => left.order.localeCompare(right.order) || left.label.localeCompare(right.label, "ko"))
    .map(({ order: _order, ...option }) => option);
}
