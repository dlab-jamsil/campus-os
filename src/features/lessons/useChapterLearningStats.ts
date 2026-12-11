import { useContext, useEffect, useState } from "react";
import type { LearningChapterSummary } from "../../entities/lesson/learning-summary";
import { LessonLearningContext } from "./lesson-learning-context";

export type ChapterLearningStats = {
  /** 챕터 ID별 학생 완료율·검토 대기. 서버 학습 현황 요약의 chapters입니다. */
  byChapter: Map<string, LearningChapterSummary>;
  targetStudentCount: number;
  pendingReviewCount: number;
};

/**
 * 목차 행과 학습 현황 탭 라벨에 쓰는 챕터 지표입니다. 학생 목록은 필요 없으므로 가장 작은 페이지(1명)로 요약만 받습니다.
 * `refreshKey`가 바뀌면 다시 받습니다(예: 학습 현황에서 답안을 확인한 뒤 목차로 돌아올 때).
 */
export function useChapterLearningStats(collectionId: string, refreshKey: unknown) {
  const { access } = useContext(LessonLearningContext);
  const [stats, setStats] = useState<ChapterLearningStats | null>(null);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!access) return;
    const controller = new AbortController();
    setError("");
    void Promise.resolve().then(() => access.summary({ collectionId, classId: "", query: "", sort: "RISK", page: 0, size: 1 }, controller.signal))
      .then(data => { if (!controller.signal.aborted) setStats({ byChapter: new Map(data.chapters.map(chapter => [chapter.chapterId, chapter])), targetStudentCount: data.totals.targetStudentCount, pendingReviewCount: data.totals.pendingReviewCount }); })
      .catch(() => { if (!controller.signal.aborted) setError("학생 진도를 불러오지 못했습니다."); });
    return () => controller.abort();
  }, [access, collectionId, refreshKey, retry]);
  return { stats, error, retry: () => setRetry(value => value + 1) };
}
