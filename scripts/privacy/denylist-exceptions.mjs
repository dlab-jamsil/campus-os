// 해시 금칙어 검사의 예외. 브랜드 정리(#604)가 의도적으로 남긴 공개 식별자와 기록 경로만 둔다.
// 전화·이메일·주민번호 패턴 검사에는 적용하지 않는다. 예외를 늘리면 CONTRIBUTING의 "금칙어 예외"도 고친다.

// 과거 기록이라 고치지 않는 경로: 변경 이력, PR 검증 기록, 시안 캡처 폴더.
export function isDenylistExcludedPath(file) {
  return file === "CHANGELOG.md" || file.startsWith("docs/reviews/") || file.split("/").includes("screenshots");
}

const masks = [
  // GitHub 조직·저장소 링크(이슈·PR·커밋 주소). 조직 이름은 저장소 주소 자체라 숨길 수 없다.
  { files: () => true, pattern: /https?:\/\/github\.com\/[^\s)\]>"'`]+/g },
  // 셀프호스티드 runner 라벨(runs-on 줄). 공개 저장소에서는 선택되지 않는 비공개 인프라 이름이다.
  { files: (file) => file.startsWith(".github/workflows/"), pattern: /^\s*runs-on:.*$/gm },
  // 이전 교안 Markdown 페이지 구분 표식 호환(읽기 전용).
  { files: (file) => file === "src/entities/lesson/markdown-format.ts", pattern: /<!-- [a-z][a-z-]*:page -->/g },
];

// 예외 구간을 NUL로 바꿔 금칙어와 겹치지 않게 한다. 줄 수와 줄 번호는 유지한다.
export function maskDenylistExceptions(file, text) {
  let masked = text;
  for (const { files, pattern } of masks) {
    if (!files(file)) continue;
    masked = masked.replace(pattern, (match) => match.replace(/[^\n]/g, "\u0000"));
  }
  return masked;
}
