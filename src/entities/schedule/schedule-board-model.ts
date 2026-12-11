import type { ScheduleSession } from "./api/schedule-mapper";

export type ScheduleBoardGrouping = "room" | "instructor";

export type ScheduleBoardColumn = {
  id: string;
  name: string;
  isCurrent: boolean;
  /** Room columns carry the room value used when a class is added from an empty cell. */
  room?: string;
};

export type ScheduleBoardRow = {
  id: string;
  day: string;
  time: string;
  sessionsByColumn: Record<string, ScheduleSession[]>;
};

export type ScheduleBoardReadModel = {
  columns: ScheduleBoardColumn[];
  weekdayRows: ScheduleBoardRow[];
  saturdayRows: ScheduleBoardRow[];
  hasWeekdaySessions: boolean;
  hasSaturdaySessions: boolean;
};

export type ScheduleBoardSlotPreset = {
  dayOfWeek: "MONDAY" | "TUESDAY" | "WEDNESDAY" | "THURSDAY" | "FRIDAY" | "SATURDAY" | "SUNDAY";
  startTime: string;
};

const dayLabels = ["일", "월", "화", "수", "목", "금", "토"];
const dayOrder: Record<string, number> = { 월: 1, 화: 2, 수: 3, 목: 4, 금: 5, 토: 6, 일: 7 };
const dayOfWeekByLabel: Record<string, ScheduleBoardSlotPreset["dayOfWeek"]> = {
  월: "MONDAY", 화: "TUESDAY", 수: "WEDNESDAY", 목: "THURSDAY", 금: "FRIDAY", 토: "SATURDAY", 일: "SUNDAY",
};
const unassignedInstructor = { id: "unassigned", name: "미배정" };
const weekdaySlots = [
  { day: "월", time: "15:00 ~ 17:00" }, { day: "월", time: "17:00 ~ 19:00" }, { day: "월", time: "19:00 ~ 21:00" },
  { day: "화", time: "15:00 ~ 17:00" }, { day: "화", time: "17:00 ~ 19:00" }, { day: "화", time: "19:00 ~ 21:00" },
  { day: "수", time: "15:00 ~ 17:00" }, { day: "수", time: "17:00 ~ 19:00" }, { day: "수", time: "19:00 ~ 21:00" },
  { day: "목", time: "15:00 ~ 17:00" }, { day: "목", time: "17:00 ~ 19:00" }, { day: "목", time: "19:00 ~ 21:00" },
  { day: "금", time: "15:00 ~ 17:00" }, { day: "금", time: "17:00 ~ 19:00" }, { day: "금", time: "19:00 ~ 21:00" },
];
const saturdaySlots = ["10:00 ~ 12:00", "13:00 ~ 15:00", "15:00 ~ 17:00", "17:00 ~ 19:00"]
  .map((time) => ({ day: "토", time }));

const getDay = (isoDate: string) => dayLabels[new Date(`${isoDate}T00:00:00`).getDay()];
const regularDayLabels = Object.fromEntries(Object.entries(dayOfWeekByLabel).map(([label, day]) => [day, label]));
const boardDay = (session: ScheduleSession) => session.type === "regular" && session.classSlot
  ? regularDayLabels[session.classSlot.dayOfWeek] : getDay(session.date);
const getTime = (session: ScheduleSession) => {
  const slot = session.type === "regular" && session.classSlot ? session.classSlot : session;
  return `${slot.startsAt.slice(0, 5)} ~ ${slot.endsAt.slice(0, 5)}`;
};
const getInstructor = (session: ScheduleSession) => session.instructor ?? unassignedInstructor;
export const scheduleSessionRoom = (session: ScheduleSession) =>
  ((session.type === "regular" && session.classSlot ? session.classSlot.room : session.room) ?? "").trim();
export const unassignedRoomLabel = "강의실 미정";
const roomColumnId = (room: string) => room ? `room:${room}` : "room:";
const roomOrder = (a: ScheduleBoardColumn, b: ScheduleBoardColumn) =>
  Number(!a.room) - Number(!b.room) || a.name.localeCompare(b.name, "ko", { numeric: true });

export const parseScheduleBoardSlot = (day: string, time: string): ScheduleBoardSlotPreset | null => {
  const dayOfWeek = dayOfWeekByLabel[day];
  const startTime = time.match(/^(\d{2}:\d{2})\s*~/)?.[1];
  return dayOfWeek && startTime ? { dayOfWeek, startTime } : null;
};

export const createScheduleBoardReadModel = (
  sessions: ScheduleSession[],
  currentInstructor: { id: string; name: string } | null,
  instructorDirectory: Array<{ id: string; name: string }> = [],
  grouping: ScheduleBoardGrouping = "instructor",
): ScheduleBoardReadModel => {
  const columnsById = new Map<string, ScheduleBoardColumn>();
  const columnOf = (session: ScheduleSession) => grouping === "room"
    ? roomColumnId(scheduleSessionRoom(session)) : getInstructor(session).id;
  if (grouping === "room") {
    sessions.forEach((session) => {
      const room = scheduleSessionRoom(session);
      columnsById.set(roomColumnId(room), { id: roomColumnId(room), name: room || unassignedRoomLabel, isCurrent: false, room });
    });
    if (columnsById.size === 0) columnsById.set(roomColumnId(""), { id: roomColumnId(""), name: unassignedRoomLabel, isCurrent: false, room: "" });
  } else instructorDirectory.forEach((instructor) => {
    columnsById.set(instructor.id, { ...instructor, isCurrent: instructor.id === currentInstructor?.id });
  });
  if (grouping === "instructor" && currentInstructor) {
    columnsById.set(currentInstructor.id, { ...currentInstructor, isCurrent: true });
  }
  if (grouping === "instructor") sessions.forEach((session) => {
    const instructor = getInstructor(session);
    columnsById.set(instructor.id, {
      ...instructor,
      isCurrent: instructor.id === currentInstructor?.id,
    });
  });
  if (grouping === "instructor" && columnsById.size === 0) {
    columnsById.set(unassignedInstructor.id, { ...unassignedInstructor, isCurrent: false });
  }

  const rowsById = new Map<string, ScheduleBoardRow>();
  [...weekdaySlots, ...saturdaySlots].forEach(({ day, time }) => {
    const id = `${day}|${time}`;
    rowsById.set(id, { id, day, time, sessionsByColumn: {} });
  });
  sessions.forEach((session) => {
    const day = boardDay(session);
    const time = getTime(session);
    const id = `${day}|${time}`;
    const row = rowsById.get(id) ?? { id, day, time, sessionsByColumn: {} };
    const columnId = columnOf(session);
    const cellSessions = [...(row.sessionsByColumn[columnId] ?? [])];
    const sameClassIndex = session.type === "regular"
      ? cellSessions.findIndex((item) => item.type === "regular" && item.classId === session.classId)
      : -1;
    if (sameClassIndex >= 0) {
      const representative = cellSessions[sameClassIndex];
      if (representative.status === "cancelled" && session.status !== "cancelled") {
        cellSessions[sameClassIndex] = session;
      }
    } else {
      cellSessions.push(session);
    }
    row.sessionsByColumn[columnId] = cellSessions
      .sort((a, b) => a.className.localeCompare(b.className, "ko") || a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
    rowsById.set(id, row);
  });

  const rows = [...rowsById.values()].sort((a, b) =>
    dayOrder[a.day] - dayOrder[b.day] || a.time.localeCompare(b.time));
  const columns = [...columnsById.values()].sort(grouping === "room" ? roomOrder : (a, b) =>
    Number(b.isCurrent) - Number(a.isCurrent) || a.name.localeCompare(b.name, "ko"));

  return {
    columns,
    weekdayRows: rows.filter((row) => row.day !== "토" && row.day !== "일"),
    saturdayRows: rows.filter((row) => row.day === "토"),
    hasWeekdaySessions: sessions.some((session) => !["토", "일"].includes(boardDay(session))),
    hasSaturdaySessions: sessions.some((session) => boardDay(session) === "토"),
  };
};

const minutesOf = (time: string) => {
  const match = time.match(/^(\d{2}):(\d{2})/);
  return match ? Number(match[1]) * 60 + Number(match[2]) : NaN;
};

/** 캠퍼스 시각(now)이 이 행의 요일·시간 칸 안에 있는지 판정한다. 끝 시각은 포함하지 않는다. */
export const isScheduleBoardRowNow = (row: Pick<ScheduleBoardRow, "day" | "time">, now: { date: string; time: string }) => {
  if (getDay(now.date) !== row.day) return false;
  const [start, end] = row.time.split("~").map((part) => minutesOf(part.trim()));
  const current = minutesOf(now.time);
  return current >= start && current < end;
};
