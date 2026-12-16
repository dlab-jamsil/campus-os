import { useCallback, useRef, useState } from "react";
import type { CourseRequester } from "../../entities/course/api/course-roadmap-repository";
import { getCollectionCourseLinks, getCourseLessonLinks, getLessonLinkOverview, saveCourseLessonLinks, setClassLessonOpening } from "../../entities/course/api/course-lesson-links-repository";
import type { CourseLessonLinkInput, CourseLessonLinks, LessonLinkClass } from "../../entities/course/model/lesson-links";
import { isApiError } from "../../shared/api/api-error";

export function useCourseLessonLinks(requester: CourseRequester | null, scopeKey: string | null, canEdit: boolean, classes: LessonLinkClass[]) {
  const scope = useRef({ requester, scopeKey });
  const busy = useRef(false);
  if (scope.current.requester !== requester || scope.current.scopeKey !== scopeKey) scope.current = { requester, scopeKey };
  const [cache, setCache] = useState<{ scope: typeof scope.current; links: Record<string, CourseLessonLinks> }>({ scope: scope.current, links: {} });
  const byCourse = cache.scope === scope.current ? cache.links : {};
  const setByCourse = (update: (previous: Record<string, CourseLessonLinks>) => Record<string, CourseLessonLinks>) => {
    const current = scope.current;
    setCache(previous => ({ scope: current, links: update(previous.scope === current ? previous.links : {}) }));
  };
  const load = useCallback(async (courseId: string, signal?: AbortSignal) => {
    if (!requester) throw new Error("교안 연결을 조회할 수 없습니다.");
    const current = scope.current;
    const result = await getCourseLessonLinks(requester, courseId, signal);
    if (scope.current === current && !signal?.aborted) setByCourse(previous => ({ ...previous, [courseId]: result }));
    return result;
  }, [requester, scopeKey]);
  // BE #423: 과정 선택기 개요(연결 수·모순 수)와 한 교안이 연결된 과정. 화면이 필요할 때만 부릅니다.
  const loadOverview = useCallback((signal?: AbortSignal) => {
    if (!requester) return Promise.reject(new Error("교안 연결을 조회할 수 없습니다."));
    return getLessonLinkOverview(requester, signal);
  }, [requester]);
  const loadCollectionLinks = useCallback((collectionId: string, signal?: AbortSignal) => {
    if (!requester) return Promise.reject(new Error("연결된 과정을 조회할 수 없습니다."));
    return getCollectionCourseLinks(requester, collectionId, signal);
  }, [requester]);
  const mutate = async (courseId: string, action: (snapshot: CourseLessonLinks) => Promise<CourseLessonLinks>) => {
    if (!requester || busy.current) throw new Error("저장 중입니다. 잠시 후 다시 시도해 주세요.");
    const snapshot = byCourse[courseId];
    if (!snapshot) throw new Error("연결 목록을 먼저 불러와 주세요.");
    const current = scope.current;
    busy.current = true;
    try {
      const saved = await action(snapshot);
      if (scope.current === current) setByCourse(previous => ({ ...previous, [courseId]: saved }));
      return saved;
    } catch (cause) {
      if (scope.current !== current) throw new Error("로그인 정보가 변경되었습니다. 다시 불러와 주세요.");
      if (isApiError(cause) && [403, 404, 409].includes(cause.status ?? 0)) {
        if (scope.current === current) setByCourse(previous => { const next = { ...previous }; delete next[courseId]; return next; });
        try { await load(courseId); } catch { throw new Error("최신 연결 목록을 불러오지 못했습니다. 다시 불러온 뒤 변경해 주세요."); }
        throw new Error(cause.status === 409 ? "다른 변경이 먼저 저장되었습니다. 최신 목록을 불러왔습니다. 내용을 확인한 뒤 다시 변경해 주세요." : "권한이나 연결이 변경되었습니다. 최신 목록을 확인해 주세요.");
      }
      throw cause;
    } finally { busy.current = false; }
  };
  return { byCourse, load, loadOverview, loadCollectionLinks, canEdit, classes,
    save: (courseId: string, links: CourseLessonLinkInput[]) => {
      if (!requester || !canEdit) return Promise.reject(new Error("과정 연결과 과정 수강생 공개를 변경할 권한이 없습니다."));
      return mutate(courseId, snapshot => saveCourseLessonLinks(requester, courseId, snapshot.version, links));
    },
    open: (courseId: string, classId: string, collectionId: string, opened: boolean) => {
      if (!requester || !classes.some(item => item.id === classId && item.courseId === courseId && item.canOpen)) return Promise.reject(new Error("이 반의 공개 설정을 변경할 권한이 없습니다."));
      return mutate(courseId, snapshot => setClassLessonOpening(requester, classId, collectionId, snapshot.version, opened));
    },
  };
}
