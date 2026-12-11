import type { CourseDefinition, RoadmapGroup } from "../../models";

export type CourseGroup = { label: string; courses: CourseDefinition[] };

/**
 * 과정을 로드맵 트랙 순서로 묶습니다. 여러 트랙에 있는 과정은 처음 나온 트랙에만 두고,
 * 어느 트랙에도 없는 운영 과정은 `기타`로 모읍니다. 사용 안 함 과정은 빼고, 트랙 안은 단계 순서입니다.
 */
export function groupCoursesByTrack(courses: CourseDefinition[], tracks: RoadmapGroup[]): CourseGroup[] {
  const active = courses.filter(course => course.status !== "사용 안 함");
  const byId = new Map(active.map(course => [course.id, course]));
  const placed = new Set<string>();
  const byName = (a: CourseDefinition, b: CourseDefinition) => a.name.localeCompare(b.name, "ko");
  const groups = [...tracks].sort((a, b) => a.order - b.order).flatMap(track => {
    const members = [...track.items].sort((a, b) => a.sequence - b.sequence).flatMap(item => {
      const course = byId.get(item.courseId);
      if (!course || placed.has(course.id)) return [];
      placed.add(course.id);
      return [course];
    });
    return members.length ? [{ label: track.label, courses: members }] : [];
  });
  const rest = active.filter(course => !placed.has(course.id)).sort(byName);
  return rest.length ? [...groups, { label: groups.length ? "기타" : "과정", courses: rest }] : groups;
}
