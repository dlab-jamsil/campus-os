// node --test scripts/privacy/rules.test.mjs
// 양성 예시는 문자열을 이어 붙여 만든다. 이 파일 자체가 privacy-guard에 걸리지 않게 하기 위해서다.
import assert from "node:assert/strict";
import test from "node:test";
import { createDenylistMatcher, DenylistFormatError, formatDenylistEntry, hashDenylistTerm, normalizeForDenylist, parseDenylist } from "./denylist.mjs";
import { findEmails, findPersonalData, findPhoneNumbers, findResidentNumbers, isAllowedImagePath, isImagePath, lineNumberAt } from "./rules.mjs";

const join = (...parts) => parts.join("");

test("비예약 휴대폰 번호를 찾는다", () => {
  for (const sample of [join("010-98", "76-5432"), join("010.98", "76.5432"), join("010 98", "76 5432"), join("0109876", "5432"), join("011-987-", "6543"), `연락처: ${join("010-55", "55-1212")}입니다`]) {
    assert.equal(findPhoneNumbers(sample).length, 1, sample.replace(/\d/g, "#"));
  }
});

test("예약·마스킹 휴대폰 번호와 다른 숫자는 허용한다", () => {
  for (const sample of ["010-0000-1234", "010-1234-5678", "010-****-5678", "010-12**-****", "2026-12-10", "v0.10.12345678", "id_01098765432", "#01098765432a", "1.0109876543"]) {
    assert.deepEqual(findPhoneNumbers(sample), [], sample);
  }
});

test("일반전화·인터넷전화·대표번호를 찾고 예약 번호는 허용한다", () => {
  for (const sample of [join("02-41", "9-9301"), join("031-98", "7-6543"), join("(02)", " 987-6543"), join("070-98", "76-5432"), join("1588-", "1234")]) {
    assert.equal(findPhoneNumbers(sample).length, 1, sample.replace(/\d/g, "#"));
  }
  for (const sample of ["02-0000-1234", "02-000-1234", "031-1234-5678", "02-123-4567", "1588-0000", "2026-1234", "12:00-1600", "0.02-123-4567"]) {
    assert.deepEqual(findPhoneNumbers(sample), [], sample);
  }
});

test("허용 도메인이 아닌 이메일을 찾는다", () => {
  for (const sample of [join("parent", "@", "gmail.com"), join("mailto:", "staff", "@", "naver.com"), join("a.b+c", "@", "school.co.kr"), join("x", "@", "example.com.evil.org")]) {
    assert.equal(findEmails(sample).length, 1, sample);
  }
});

test("예약 도메인, 파일 이름, URL 사용자 정보, 패키지 범위는 이메일로 보지 않는다", () => {
  for (const sample of ["teacher@example.com", "a@sub.example.org", "x@campus.test", "y@host.invalid", "1+goder@users.noreply.github.com", "logo@2x.png", "https://user:secret@example.run.app", "https://user:pw@storage.googleapis.com/file", "@tiptap/core@3.3.0", "react-dom@19.0.0"]) {
    assert.deepEqual(findEmails(sample), [], sample);
  }
});

test("주민등록번호를 찾고 마스킹·유효하지 않은 날짜는 허용한다", () => {
  for (const sample of [join("900101-", "1234567"), join("051231 ", "4000001"), join("주민번호 ", "880315-", "5123456")]) {
    assert.equal(findResidentNumbers(sample).length, 1, sample.replace(/\d/g, "#"));
  }
  for (const sample of ["900101-1******", "123456-1234567", "901301-1234567", "900100-1234567", "900101-9234567", "9001011234567", "2026-12-10-1234567"]) {
    assert.deepEqual(findResidentNumbers(sample), [], sample);
  }
});

test("여러 종류를 위치 순서로 모으고 줄 번호를 계산한다", () => {
  const text = ["첫 줄", join("메일 ", "a", "@", "gmail.com"), join("전화 010-98", "76-5432")].join("\n");
  const findings = findPersonalData(text);
  assert.deepEqual(findings.map((finding) => finding.kind), ["이메일 주소", "휴대폰 번호"]);
  assert.deepEqual(findings.map((finding) => lineNumberAt(text, finding.index)), [2, 3]);
});

test("이미지는 허용 경로에서만 추가·변경할 수 있다", () => {
  for (const file of ["src/assets/ui/icon.svg", "public/images/curriculum/a.webp", "docs/reviews/605/desktop.png", "docs/design/2026-12-v14/a.jpg", "public/logo.png"]) {
    assert.equal(isAllowedImagePath(file), true, file);
  }
  for (const file of ["screenshot.png", "tests/e2e/capture.png", "public/fonts/preview.png", "public/curriculum-guide/chars/a.png", "src/features/x/photo.jpg", "docs/student.jpeg", "public/sub/a.gif", "docs/reviews/../../a.png"]) {
    assert.equal(isAllowedImagePath(file), false, file);
  }
  assert.equal(isImagePath("a/B.JPG"), true);
  assert.equal(isImagePath("a/b.woff2"), false);
});

test("금칙어 정규화는 소문자·NFKC로 바꾸고 공백·하이픈을 지운다", () => {
  assert.equal(normalizeForDenylist("Ab-C d–E Ｆ"), "abcdef");
});

test("해시 금칙어는 정규화한 부분 문자열과 일치하고 번호만 돌려준다", () => {
  const terms = [join("샘", "플", "캠", "퍼", "스"), join("Secret", "-Name")];
  const listText = ["# 주석", ...terms.map((term) => formatDenylistEntry(hashDenylistTerm(term))), ""].join("\n");
  const matcher = createDenylistMatcher(parseDenylist(listText));
  assert.equal(matcher.size, 2);

  const hits = matcher.matchText(["관련 없는 줄", join("여기 샘플 캠", "퍼스 문구"), join("SECRET name", "과 샘플캠퍼스")].join("\n"));
  assert.deepEqual(hits, [{ line: 2, numbers: [1] }, { line: 3, numbers: [1, 2] }]);
  assert.equal(JSON.stringify(hits).includes("샘플"), false, "결과에 원문이 들어가면 안 된다.");

  assert.equal(matcher.matchLine("샘플 캠프 secretary").size, 0);
  assert.equal(createDenylistMatcher([]).matchLine("무엇이든").size, 0);
});

test("금칙어 목록 형식 오류는 원문 없이 줄 번호만 알린다", () => {
  assert.throws(() => parseDenylist("원문금칙어"), (error) => error instanceof DenylistFormatError && !error.message.includes("원문금칙어") && /1번째 줄/.test(error.message));
  assert.throws(() => parseDenylist(`${"a".repeat(64)} 1`), DenylistFormatError);
  assert.equal(parseDenylist(`${"A".repeat(64)}:3\n\n# x`)[0].hash, "a".repeat(64));
  assert.throws(() => hashDenylistTerm(" - "), /2글자/);
});

test("금칙어 예외: 기록 경로는 제외하고 GitHub 링크·runner 라벨·이전 표식만 가린다", async () => {
  const { isDenylistExcludedPath, maskDenylistExceptions } = await import("./denylist-exceptions.mjs");
  for (const file of ["CHANGELOG.md", "docs/reviews/605/README.md", "docs/design/2026-12-v14/507/screenshots/a.md"]) assert.equal(isDenylistExcludedPath(file), true, file);
  for (const file of ["README.md", "docs/PRODUCT_DECISIONS.md", "src/a.ts"]) assert.equal(isDenylistExcludedPath(file), false, file);

  const term = join("acme", "corp");
  const matcher = createDenylistMatcher(parseDenylist(formatDenylistEntry(hashDenylistTerm(term))));
  const hits = (file, text) => matcher.matchText(maskDenylistExceptions(file, text)).map((hit) => hit.line);

  const doc = [`[#1](https://github.com/${term}/repo/issues/1)`, `${term} 본문`].join("\n");
  assert.deepEqual(hits("docs/A.md", doc), [2], "링크만 가리고 같은 이름의 본문은 잡는다.");
  const workflow = [`    runs-on: \${{ fromJSON('["self-hosted","${term}-docker"]') }}`, `      name: ${term}`].join("\n");
  assert.deepEqual(hits(".github/workflows/ci.yml", workflow), [2]);
  assert.deepEqual(hits("docs/A.md", workflow), [1, 2], "runs-on 예외는 workflow 파일에만 적용한다.");
  const marker = `const legacy = ["<!-- ${term}:page -->"]; // ${term}`;
  assert.deepEqual(hits("src/entities/lesson/markdown-format.ts", marker), [1], "표식 밖의 같은 이름은 잡는다.");
  assert.deepEqual(hits("src/entities/lesson/markdown-format.ts", `["<!-- ${term}:page -->"]`), []);
});
