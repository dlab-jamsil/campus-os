import type { ApiClient } from "../../../shared/api/api-client";
import { asBoolean, asEnum, asId, asIsoDate, asIsoInstant, asIsoTime, asNonNegativeInteger, asRecord, asString } from "../../../shared/api/wire-contract";
import { list, nullable } from "./parent-parser";
import type { ParentMakeupCandidates } from "../models";

export function parseParentMakeupCandidates(value: unknown): ParentMakeupCandidates {
  const o = asRecord(value);
  return {
    makeupId: asId(o.makeupId, "makeupId"), version: asNonNegativeInteger(o.version, "version"),
    timezone: asString(o.timezone, "timezone"), from: asIsoDate(o.from, "from"), through: asIsoDate(o.through, "through"),
    state: asEnum(o.state, ["PREPARING", "SHARED", "CLOSED"] as const, "state"), message: nullable(o.message, "message", asString),
    items: list(o.items, "items", (value, path) => {
      const c = asRecord(value, path);
      return { sessionId: asId(c.sessionId, path + ".sessionId"), className: asString(c.className, path + ".className"), instructorName: asString(c.instructorName, path + ".instructorName"), date: asIsoDate(c.date, path + ".date"), startsAt: asIsoTime(c.startsAt, path + ".startsAt"), endsAt: asIsoTime(c.endsAt, path + ".endsAt"), room: nullable(c.room, path + ".room", asString), past: asBoolean(c.past, path + ".past"), excluded: asBoolean(c.excluded, path + ".excluded") };
    }),
  };
}
export async function getParentMakeupCandidates(client: ApiClient, id: string, signal?: AbortSignal) {
  return parseParentMakeupCandidates((await client.request(`/v1/parent/makeups/${encodeURIComponent(id)}/candidates`, { signal })).data);
}
export async function selectParentMakeup(client: ApiClient, id: string, sessionId: number, version: number) {
  const o = asRecord((await client.request(`/v1/parent/makeups/${encodeURIComponent(id)}/selection`, { method: "POST", body: { sessionId, version } })).data);
  asId(o.id, "id"); asNonNegativeInteger(o.version, "version"); asEnum(o.status, ["SCHEDULED"] as const, "status");
  return asIsoInstant(o.scheduledAt, "scheduledAt");
}
