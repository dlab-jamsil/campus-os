import type { AuthenticatedRequester } from "../../schedule/api/schedule-repository";
import { getClassLessonLinks } from "../../course/api/course-lesson-links-repository";
import { getLessonCollectionOutline } from "../../lesson/api/lesson-material-repository";
import { buildProgressOptions, type PreviousProgress, type ProgressPlan } from "../progress-plan";
import { getClassLog } from "./class-log-repository";

/** 직전 기록을 찾을 때 거슬러 올라가는 최대 회차 수. 미작성 회차가 이어져도 요청이 늘지 않게 제한한다. */
export const PREVIOUS_LOG_LOOKUP_LIMIT = 3;
export type ProgressPlanInput = { classId: string; previousSessions: Array<{ id: string; date: string }> };

/**
 * 기존 계약만 사용한다: 반 교안 연결(BE #410) → 교안 목차 → 같은 반 이전 회차의 수업 기록(BE #380).
 * 게시된 교안만 순서대로 쓰며, 이전 기록 조회 실패는 빈 기록으로 바꾸지 않고 previousError로 돌려준다.
 */
export async function loadProgressPlan(requester: AuthenticatedRequester, input: ProgressPlanInput, signal?: AbortSignal): Promise<ProgressPlan> {
  const links = await getClassLessonLinks(requester, input.classId, signal);
  const ordered = links.links.filter(link => link.published).sort((a, b) => a.sequence - b.sequence);
  const outlines = await Promise.all(ordered.map(link => getLessonCollectionOutline(requester, link.collectionId, signal)));
  let previous: PreviousProgress | null = null;
  let previousError = false;
  for (const session of input.previousSessions.slice(0, PREVIOUS_LOG_LOOKUP_LIMIT)) {
    try {
      const log = await getClassLog(requester, session.id);
      if (log) { previous = { sessionId: session.id, date: session.date, progress: log.progress }; break; }
    } catch (cause) {
      if (signal?.aborted) throw cause;
      previousError = true; break;
    }
  }
  return { options: buildProgressOptions(outlines), previous, hasEarlierSessions: input.previousSessions.length > 0, previousError };
}
