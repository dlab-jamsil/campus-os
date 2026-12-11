import { useMemo } from "react";
import type { CourseDefinition, RoadmapGroup } from "../../entities/models";
import { groupCoursesByTrack } from "../../entities/course/lib/course-groups";
import { SearchableSelect, type SearchableOption } from "../../shared/ui/SearchableSelect";

/** 과정 목록 앞에 두는 범위 선택지. 예: `내 반 과정`, `과정 전체`. */
export type CoursePickerScope = { value: string; label: string; description?: string };

type Props = {
  ariaLabel: string;
  courses: CourseDefinition[];
  tracks: RoadmapGroup[];
  value: string;
  onChange: (value: string) => void;
  scopes?: CoursePickerScope[];
  /** 과정 옆에 보일 짧은 문구. 예: 연결 수, 확인 필요. */
  describe?: (course: CourseDefinition) => string | undefined;
  disabled?: boolean;
};

/** 트랙별로 묶고 이름·트랙으로 검색하는 과정 선택기. 교안 목록과 과정별 교안 연결에서 함께 씁니다. */
export function CoursePicker({ ariaLabel, courses, tracks, value, onChange, scopes = [], describe, disabled }: Props) {
  const options = useMemo<SearchableOption[]>(() => [
    ...scopes,
    ...groupCoursesByTrack(courses, tracks).flatMap(group => group.courses.map(course => ({ value: course.id, label: course.name, group: group.label, description: describe?.(course) }))),
  ], [courses, tracks, scopes, describe]);
  return <SearchableSelect ariaLabel={ariaLabel} disabled={disabled} emptyText="일치하는 과정이 없습니다." onChange={onChange} options={options} placeholder="과정 검색" value={value} />;
}
