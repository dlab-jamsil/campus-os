import type { TeacherSession } from "./models";

/** 같은 반에서 이 회차보다 먼저 시작한 회차를 최근 순으로 돌려준다. 다음 진도 기본값의 근거로만 쓴다. */
export function previousClassSessions(sessions: Pick<TeacherSession, "id" | "classId" | "date" | "startsAt">[], current: Pick<TeacherSession, "id" | "classId" | "date" | "startsAt">) {
  const at = (session: Pick<TeacherSession, "date" | "startsAt">) => `${session.date}T${session.startsAt}`;
  return sessions
    .filter(session => session.classId === current.classId && session.id !== current.id && at(session) < at(current))
    .sort((a, b) => at(b).localeCompare(at(a)))
    .map(session => ({ id: session.id, date: session.date }));
}
