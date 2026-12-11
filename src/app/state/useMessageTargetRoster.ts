import { useCallback, useEffect, useState } from "react";
import type { MessageTargetStudent } from "../../entities/messages/message-target-filter";
import { getAllStudentDirectoryItems, type StudentRequester } from "../../entities/student/api/student-directory-repository";
import type { StudentDirectoryItem } from "../../entities/student/api/student-directory-mapper";
import { isApiError } from "../../shared/api/api-error";

const toTargetStudent = (item: StudentDirectoryItem): MessageTargetStudent => ({
  id: item.id,
  name: item.name,
  grade: item.grade,
  guardianLabel: item.primaryGuardian?.displayName ?? "대표 보호자 미등록",
  classes: item.enrollments.map(enrollment => ({ id: enrollment.classId, label: enrollment.className })),
  instructors: item.enrollments.flatMap(enrollment => enrollment.instructor ? [{ id: enrollment.instructor.id, label: enrollment.instructor.name }] : []),
});

/**
 * Every active student the signed-in user may read, for condition-based message targets. The server scopes the
 * roster; the messages page is admin/staff only. Loaded only while the messages page is open.
 */
export function useMessageTargetRoster(requester: StudentRequester | null, scopeKey: string | null) {
  const [items, setItems] = useState<MessageTargetStudent[]>([]);
  const [isLoading, setLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [revision, setRevision] = useState(0);
  const retry = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    setItems([]); setError(null); setLoading(false);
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
  return { items, isLoading, error, retry };
}
