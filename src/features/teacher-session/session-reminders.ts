import type { TeacherSession } from "../../entities/class-log/models";

export type SessionPromptKind = "start" | "end";
const seenInMemory = new Set<string>();
const key = (scope: string, sessionId: string, kind: SessionPromptKind) => `campus-os.teacher-prompt:v1:${scope}:${sessionId}:${kind}`;
export function wasPromptShown(scope: string, sessionId: string, kind: SessionPromptKind) {
  const id = key(scope, sessionId, kind);
  try { return seenInMemory.has(id) || sessionStorage.getItem(id) === "seen"; } catch { return seenInMemory.has(id); }
}
export function markPromptShown(scope: string, sessionId: string, kind: SessionPromptKind) {
  const id = key(scope, sessionId, kind); seenInMemory.add(id);
  try { sessionStorage.setItem(id, "seen"); } catch { /* Reminders remain suppressed for this mounted browser session. */ }
}
export function submissionId(scope: string, sessionId: string) {
  const id = `campus-os.class-log-request:v1:${scope}:${sessionId}`;
  try {
    const previous = sessionStorage.getItem(id);
    if (previous && /^[0-9a-f-]{36}$/i.test(previous)) return previous;
    const next = crypto.randomUUID(); sessionStorage.setItem(id, next); return next;
  } catch { return crypto.randomUUID(); }
}
/** The schedule API has local dates/times; this campus operates in Asia/Seoul. */
export const sessionStage = (session: Pick<TeacherSession, "date" | "startsAt" | "endsAt">, now: number) => {
  const start = Date.parse(`${session.date}T${session.startsAt}+09:00`);
  const end = Date.parse(`${session.date}T${session.endsAt}+09:00`);
  return now < start ? "upcoming" : now < end ? "running" : "ended";
};
