type Identity = { id?: string; name: string; grade: string };
export type RosterRow = Identity | { studentId?: string; student: string; grade: string };

function identity(row: RosterRow): Identity {
  return "student" in row ? { id: row.studentId, name: row.student, grade: row.grade } : row;
}

export const studentNumber = (id: string) => `학생\u00a0#${id}`;

const key = ({ name, grade }: Identity) => JSON.stringify([name.trim(), grade.trim()]);

// Keep only duplicate keys, never contact details or a student's position in the list.
export function studentLabels(roster: RosterRow[]) {
  const firstIds = new Map<string, string>();
  const duplicates = new Set<string>();
  for (const row of roster) {
    const student = identity(row);
    if (!student.id) continue;
    const group = key(student);
    const first = firstIds.get(group);
    if (!first) firstIds.set(group, student.id);
    else if (first !== student.id) duplicates.add(group);
  }
  return (row: RosterRow, displayGrade?: string) => {
    const student = identity(row);
    const { id, name } = student;
    const grade = displayGrade ?? student.grade;
    const distinct = !!id && duplicates.has(key(student));
    const detail = distinct ? `${grade} · ${studentNumber(id)}` : grade;
    return { distinct, detail, text: distinct ? `${name} · ${detail}` : name };
  };
}

export type StudentLabeler = ReturnType<typeof studentLabels>;
