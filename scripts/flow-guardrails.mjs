import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const srcRoot = fileURLToPath(new URL("../src/", import.meta.url));
const sourceFiles = (directory) => readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
  const path = resolve(directory, entry.name);
  return entry.isDirectory() ? sourceFiles(path) : /\.(ts|tsx)$/.test(entry.name) ? [path] : [];
});
const source = sourceFiles(srcRoot).map((file) => readFileSync(file, "utf8")).join("\n");
const forbidden = [
  ["화면으로 이동", "이동한다고 알림만 띄우는 버튼"],
  ["화면 미리보기", "미리보기라고 알림만 띄우는 버튼"],
  ["onClick={() => undefined}", "클릭해도 아무 일도 하지 않는 버튼"],
  ["onNotify(\"학생이 등록되었습니다\")", "학생 데이터 변경 없이 성공 알림만 띄우는 등록"],
  ["notify(\"저장되었습니다\")", "데이터 변경 없이 성공 알림만 띄우는 범용 저장"],
  ["확인 처리", "운영기록 상태 변경 없이 성공 알림만 띄우는 확인"],
  ["useState(initialAccounts)", "메뉴 이동 시 초기화되는 페이지 로컬 계정 상태"],
];
const failures = forbidden.filter(([pattern]) => source.includes(pattern));

if (failures.length > 0) {
  console.error("플로우 가드레일 실패");
  failures.forEach(([pattern, description]) => console.error(`- ${description}: ${pattern}`));
  process.exit(1);
}

console.log("플로우 가드레일 통과: 가짜 이동·등록과 페이지 로컬 계정 상태가 없습니다.");
