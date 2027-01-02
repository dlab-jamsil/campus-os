import { useMemo, type ComponentProps } from "react";
import { SearchableSelect, type SearchableOption } from "./SearchableSelect";

export type StudentSearchItem = { id: string; name: string; grade?: string | null; studentNumber?: string; description?: string };
type Props = Omit<ComponentProps<typeof SearchableSelect>, "options"> & {
  students: readonly StudentSearchItem[];
  /** 전체 보기 또는 선택 해제. 선택하면 빈 문자열을 돌려준다. */
  clearLabel?: string;
};

export function studentSearchOptions(students: readonly StudentSearchItem[]): SearchableOption[] {
  const labels = students.map(student => [student.name, student.grade].filter(Boolean).join(" · "));
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const label of labels) {
    if (seen.has(label)) duplicates.add(label);
    seen.add(label);
  }
  return students.map(({ id, studentNumber, description }, index) => ({
    value: id,
    label: duplicates.has(labels[index]) ? `${labels[index]} (학생 번호 ${studentNumber ?? id})` : labels[index],
    description,
  }));
}

export function StudentSearchSelect({ students, clearLabel, ...props }: Props) {
  const options = useMemo(() => {
    const items = studentSearchOptions(students);
    return clearLabel ? [{ value: "", label: clearLabel }, ...items] : items;
  }, [students, clearLabel]);
  return <SearchableSelect placeholder="학생 이름 검색" emptyText="일치하는 학생이 없습니다." {...props} options={options} />;
}
