import assert from "node:assert/strict";
import test from "node:test";
import { studentSelectLines } from "./student-select-check.mjs";

test("기본 선택창과 공용 SelectControl로 학생을 고르는 경우를 찾는다", () => {
  assert.deepEqual(studentSelectLines("test.tsx", `<>
    <select value={selectedStudentId}>{rows}</select>
    <SelectControl>{students.map(s => <option key={s.id}>{s.name}</option>)}</SelectControl>
    <select aria-label="응시 학생">{rows}</select>
  </>`), [2, 3, 4]);
});

test("학생 상태와 수업을 고르거나 검색 가능한 명단을 쓰면 허용한다", () => {
  assert.deepEqual(studentSelectLines("test.tsx", `<>
    <select value={studentStatus}><option>재원</option></select>
    <SelectControl aria-label="학생 전환 수업">{classes}</SelectControl>
    <StudentSearchSelect students={students} value={studentId} />
  </>`), []);
});
