/** Exported chapters distinguish page boundaries from headings inside a page. */
export const MARKDOWN_PAGE_MARKER = "<!-- campus-os:page -->";
/** Page markers accepted on import; the second keeps previously exported files readable. */
export const MARKDOWN_PAGE_MARKERS: readonly string[] = [MARKDOWN_PAGE_MARKER, "<!-- dlab:page -->"];
export const LESSON_MARKDOWN_TEMPLATE = `# 파이썬 첫걸음

## 화면에 출력하기

### 이번 페이지에서 배울 내용
print 함수로 문장을 출력해 봅니다.

\`\`\`python {#hello-example} example
print("안녕하세요!")
\`\`\`

## 직접 연습하기

- 출력할 문장을 정합니다.
- 코드를 실행하고 결과를 확인합니다.

> [!TIP] 작은 따옴표도 사용할 수 있어요
> 문자열의 시작과 끝에 같은 따옴표를 사용하세요.
`;
