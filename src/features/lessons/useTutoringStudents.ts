import { useEffect, useMemo, useState } from "react";
import type { LessonTutoringAccess, LessonTutoringStudent } from "../../entities/models";

export function useTutoringStudents(access: LessonTutoringAccess | undefined, lessonId: string) {
  const [attempt, setAttempt] = useState(0);
  const load = access?.actor.role === "teacher" ? access.loadStudents : undefined;
  const request = useMemo(() => ({ load, lessonId }), [load, lessonId, access?.actor.accountId, attempt]);
  const [result, setResult] = useState<{ request: typeof request; students: LessonTutoringStudent[] | null }>();
  useEffect(() => {
    if (!request.load) return;
    const controller = new AbortController();
    const finish = (students: LessonTutoringStudent[] | null) => {
      if (!controller.signal.aborted) setResult({ request, students });
    };
    request.load(request.lessonId, controller.signal).then(finish, () => finish(null));
    return () => controller.abort();
  }, [request]);

  const students = request === result?.request ? result.students : undefined;
  return { candidates: students ?? [], failed: students === null, loading: students === undefined, retry: () => setAttempt(value => value + 1) };
}
