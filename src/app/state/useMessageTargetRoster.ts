import { useCallback, useEffect, useRef, useState } from "react";
import type { StudentGuardianRelation } from "../../entities/messages/message-guardian-recipients";
import type { MessageTargetStudent } from "../../entities/messages/message-target-filter";
import { getAllStudentDirectoryItems, getStudentDetail, type StudentRequester } from "../../entities/student/api/student-directory-repository";
import type { StudentDirectoryItem } from "../../entities/student/api/student-directory-mapper";
import { isApiError } from "../../shared/api/api-error";

const toTargetStudent = (item: StudentDirectoryItem): MessageTargetStudent => ({
  id: item.id,
  name: item.name,
  grade: item.grade,
  primaryGuardian: item.primaryGuardian ? item.primaryGuardian.relationshipLabel ?? "보호자" : null,
  classes: item.enrollments.map(enrollment => ({ id: enrollment.classId, label: enrollment.className })),
  instructors: item.enrollments.flatMap(enrollment => enrollment.instructor ? [{ id: enrollment.instructor.id, label: enrollment.instructor.name }] : []),
});

const GUARDIAN_LOOKUP_CONCURRENCY = 6;

/**
 * Every active student the signed-in user may read, for condition-based message targets. The server scopes the
 * roster; the messages page is admin/staff only. Loaded only while the messages page is open.
 * `loadGuardians` reads every registered guardian relation of the given students from the existing student detail
 * API, a few at a time, only when "all guardians" is chosen.
 */
export function useMessageTargetRoster(requester: StudentRequester | null, scopeKey: string | null) {
  const [items, setItems] = useState<MessageTargetStudent[]>([]);
  const [isLoading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [revision, setRevision] = useState(0);
  const guardianCache = useRef(new Map<string, StudentGuardianRelation[]>());
  const retry = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    setItems([]); setError(null); setLoading(false); guardianCache.current = new Map();
    if (!requester || !scopeKey) return;
    const controller = new AbortController();
    setLoading(true);
    void getAllStudentDirectoryItems(requester, controller.signal, { status: "ACTIVE" })
      .then(students => { if (!controller.signal.aborted) setItems(students.map(toTargetStudent)); })
      .catch((cause: unknown) => {
        if (controller.signal.aborted || (isApiError(cause) && cause.kind === "aborted")) return;
        setError(cause instanceof Error ? cause : new Error("발송 대상 학생을 불러오지 못했습니다."));
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [requester, scopeKey, revision]);

  const loadGuardians = useCallback(async (studentIds: string[], signal?: AbortSignal) => {
    if (!requester) throw new Error("보호자 정보를 불러올 수 없습니다.");
    const cache = guardianCache.current;
    const pending = studentIds.filter(id => !cache.has(id));
    let next = 0;
    const worker = async () => {
      while (next < pending.length) {
        const id = pending[next++];
        const detail = await getStudentDetail(requester, id, signal);
        cache.set(id, detail.guardians.map(guardian => ({ relationId: guardian.relationId, label: guardian.relationshipLabel, primary: guardian.primary })));
      }
    };
    await Promise.all(Array.from({ length: Math.min(GUARDIAN_LOOKUP_CONCURRENCY, pending.length) }, worker));
    return new Map(studentIds.map(id => [id, cache.get(id) ?? []]));
  }, [requester]);

  return { items, isLoading, error, retry, loadGuardians };
}
