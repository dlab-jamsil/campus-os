import { asArray, asEnum, asIsoDate, asNonNegativeInteger, asRecord } from "../../../shared/api/wire-contract";
import type { ParentReportAttendance } from "../models";

export function parseReportAttendance(value: unknown): ParentReportAttendance | null {
  if (value === null) return null;
  const o = asRecord(value, "attendanceSummary");
  const count = (key: string) => asNonNegativeInteger(o[key], `attendanceSummary.${key}`);
  return { from: asIsoDate(o.from, "from"), through: asIsoDate(o.through, "through"), total: count("total"), present: count("present"), late: count("late"), absent: count("absent"), unconfirmed: count("unconfirmed"), scheduledMakeups: count("scheduledMakeups"), completedMakeups: count("completedMakeups"), entries: asArray(o.entries, "entries").map(value => {
    const e = asRecord(value);
    return { date: asIsoDate(e.date, "date"), sessionNumber: asNonNegativeInteger(e.sessionNumber, "sessionNumber"), status: asEnum(e.status, ["PRESENT", "LATE", "ABSENT", "NOT_ARRIVED"] as const, "status"), makeupStatus: e.makeupStatus === null ? null : asEnum(e.makeupStatus, ["SCHEDULED", "COMPLETED"] as const, "makeupStatus") };
  }) };
}
