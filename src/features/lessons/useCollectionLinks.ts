import { useEffect, useState } from "react";
import type { CollectionCourseLink } from "../../entities/course/model/lesson-links";
import type { LessonCourseLinkAccess } from "./LessonCourseLinks";

/** 한 교안이 연결된 과정(BE #423 `course-links`). 과정마다 연결을 따로 부르지 않고 한 번에 받습니다. */
export function useCollectionLinks(collectionId: string, access?: LessonCourseLinkAccess, enabled = true) {
  const [linked, setLinked] = useState<CollectionCourseLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const load = access?.loadCollectionLinks;
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    setLoading(true); setError("");
    if (!load) { setLinked([]); setLoading(false); setError("과정 연결 정보를 확인할 수 없습니다."); return; }
    void load(collectionId, controller.signal)
      .then(items => { if (!controller.signal.aborted) setLinked(items); })
      .catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "과정 연결을 불러오지 못했습니다."); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [enabled, collectionId, load, revision]);
  return { linked, loading, error, retry: () => setRevision(value => value + 1) };
}
export type CollectionLinks = ReturnType<typeof useCollectionLinks>;

/** 교안 머리 요약의 `연결 과정 · 공개 범위`. 연결이 없으면 공개 범위를 말하지 않습니다. */
export function collectionLinkSummary(links: CollectionCourseLink[], published: boolean) {
  if (!links.length) return "연결 과정 없음";
  const courses = links.length > 1 ? `${links[0].courseName} 외 ${links.length - 1}개 과정` : links[0].courseName;
  const classes = new Set(links.flatMap(link => link.openedClasses.map(item => item.classId))).size;
  const scope = !published ? "학생에게 안 보임" : links.some(link => link.studentDefault) ? "과정 수강생 공개" : classes ? `${classes}개 반에만 공개` : "공개한 반 없음";
  return `${courses} · ${scope}`;
}
