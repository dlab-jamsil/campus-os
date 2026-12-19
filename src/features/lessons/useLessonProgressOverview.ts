import { useCallback, useEffect, useRef, useState } from "react";
import type { Lesson, LessonProgress } from "../../entities/models";
import { publicChapterIds, type LoadProgressSummary, type ProgressSummary } from "../../entities/lesson/progress-summary";

export function useLessonProgressOverview(lessons: Lesson[], enabled: boolean, load: LoadProgressSummary) {
  const scope = enabled ? publicChapterIds(lessons).join(",") : "";
  const [data, setData] = useState<ProgressSummary>({});
  const [loadedScope, setLoadedScope] = useState("");
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const detailUpdates = useRef<ProgressSummary>({});

  useEffect(() => {
    const controller = new AbortController();
    detailUpdates.current = {};
    setLoadedScope(""); setData({}); setError("");
    if (!scope) return;
    // The route may be unmounted during the same commit (including StrictMode replay).
    queueMicrotask(() => {
      if (controller.signal.aborted) return;
      load(controller.signal).then(summary => {
        if (controller.signal.aborted) return;
        setData({ ...summary, ...detailUpdates.current });
        setLoadedScope(scope);
      }).catch(() => {
        if (!controller.signal.aborted) setError("학습 진도를 불러오지 못했습니다.");
      });
    });
    return () => controller.abort();
  }, [scope, load, retry]);

  const update = useCallback((progress: LessonProgress) => {
    detailUpdates.current[progress.lessonId] = progress;
    setData(current => ({ ...current, [progress.lessonId]: progress }));
  }, []);
  function readingPending(chapterId: string | undefined, unitId: string | undefined) {
    const unit = chapterId && data[chapterId]?.units.find(item => item.unitId === unitId);
    return Boolean(unit && unit.completionType === "READING" && !unit.completedAt);
  }
  return { data, readingPending, loading: Boolean(scope && loadedScope !== scope && !error), error, retry: () => setRetry(value => value + 1), update };
}
