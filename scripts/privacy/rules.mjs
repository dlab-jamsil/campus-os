// 공개 저장소에 들어가면 안 되는 개인정보 패턴 규칙이다. 파일 시스템과 git을 모르는 순수 함수만 둔다.
// 예시 값은 아래 예약 규칙에 맞춰 작성한다. 규칙을 바꾸면 CONTRIBUTING의 "개인정보 보호 검사"도 함께 고친다.

// 휴대폰: 010-0000-xxxx, 010-1234-5678과 마스킹 값만 예시로 허용한다.
const mobilePattern = /(?<![\w.+-])(01[016789])[-. ]?(\d{3,4})[-. ]?(\d{4})(?![\w.-])/g;
// 일반전화·인터넷전화: 지역번호와 구분자가 있어야 한다. 국번 0000/000과 1234-5678·123-4567만 예시로 허용한다.
const landlinePattern = /(?<![\w.+-])\(?(0(?:2|3[1-3]|4[1-4]|5[1-5]|6[1-4]|70|80|50[2-8]))(?:\) ?|[-. ])(\d{3,4})[-. ](\d{4})(?![\w.-])/g;
// 대표번호(15xx·16xx·18xx): 뒤 번호 0000만 예시로 허용한다.
const representativePattern = /(?<![\w.+-])(1[568]\d{2})-(\d{4})(?![\w.-])/g;

const reservedMiddle = (middle) => /^0+$/.test(middle);
const reservedSequence = (middle, last) => (middle === "1234" && last === "5678") || (middle === "123" && last === "4567");

export function findPhoneNumbers(text) {
  const findings = [];
  for (const match of text.matchAll(mobilePattern)) {
    const [, , middle, last] = match;
    if (reservedMiddle(middle) || reservedSequence(middle, last)) continue;
    findings.push({ index: match.index, kind: "휴대폰 번호" });
  }
  for (const match of text.matchAll(landlinePattern)) {
    const [, , middle, last] = match;
    if (reservedMiddle(middle) || reservedSequence(middle, last)) continue;
    findings.push({ index: match.index, kind: "일반전화 번호" });
  }
  for (const match of text.matchAll(representativePattern)) {
    if (/^0+$/.test(match[2])) continue;
    findings.push({ index: match.index, kind: "대표번호" });
  }
  return findings;
}

// RFC 2606·6761 예약 도메인과 커밋 메타데이터용 noreply 주소만 허용한다.
export const allowedEmailDomains = Object.freeze([
  "example.com",
  "example.org",
  "example.net",
  "example",
  "test",
  "invalid",
  "localhost",
  "users.noreply.github.com",
  "noreply.github.com",
]);
// image@2x.png 같은 파일 이름은 이메일이 아니다.
const fileExtensionTld = /^(?:png|jpe?g|webp|gif|svg|avif|ico|css|scss|js|mjs|cjs|jsx|ts|tsx|json|md|html|py|sh|txt|woff2?|ttf|mov|mp4|webm|map|lock|yml|yaml)$/i;
// URL 사용자 정보(https://user:pw@host)는 이메일로 보지 않되 mailto: 주소는 검사한다.
const emailPattern = /(?<![\w.%+\-/]|(?<!mailto):)[A-Za-z0-9._%+-]+@((?:[A-Za-z0-9-]+\.)+([A-Za-z]{2,63}))(?![\w-])/g;

export function isAllowedEmailDomain(domain) {
  const normalized = domain.toLowerCase();
  return allowedEmailDomains.some((allowed) => normalized === allowed || normalized.endsWith(`.${allowed}`));
}

export function findEmails(text) {
  const findings = [];
  for (const match of text.matchAll(emailPattern)) {
    const [, domain, tld] = match;
    if (fileExtensionTld.test(tld) || isAllowedEmailDomain(domain)) continue;
    findings.push({ index: match.index, kind: "이메일 주소" });
  }
  return findings;
}

// 주민등록번호·외국인등록번호: 앞 6자리가 유효한 YYMMDD이고 뒤 첫 자리가 1~8이면 위반이다.
// 2020년 10월 이후 번호는 검증 숫자가 없으므로 체크섬으로 거르지 않는다. 마스킹(1******)은 숫자가 아니라 걸리지 않는다.
// 구분자 없는 13자리는 타임스탬프 등과 겹치므로 하이픈·공백이 있을 때만 본다.
const residentPattern = /(?<![\w.-])(\d{2})(\d{2})(\d{2})[- ]([1-8])\d{6}(?![\w.-])/g;

export function findResidentNumbers(text) {
  const findings = [];
  for (const match of text.matchAll(residentPattern)) {
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (month < 1 || month > 12 || day < 1 || day > 31) continue;
    findings.push({ index: match.index, kind: "주민등록번호" });
  }
  return findings;
}

export function findPersonalData(text) {
  return [...findPhoneNumbers(text), ...findEmails(text), ...findResidentNumbers(text)].sort((a, b) => a.index - b.index);
}

// 새로 추가·변경되는 이미지는 아래 경로에만 둔다. 화면 캡처는 데모·fixture 데이터로만 찍어 docs/reviews에 둔다.
export const imageExtensions = /\.(?:png|jpe?g|webp|gif|svg)$/i;
export const allowedImagePrefixes = Object.freeze([
  "src/assets/",
  "public/images/",
  "docs/reviews/",
  "docs/design/",
]);
// public 바로 아래의 사이트 아이콘·로고만 허용한다.
const allowedPublicRootImage = /^public\/[^/]+\.(?:png|svg|ico|webp)$/i;

export function isImagePath(file) {
  return imageExtensions.test(file);
}

export function isAllowedImagePath(file) {
  const normalized = file.replaceAll("\\", "/").replace(/^\.\//, "");
  if (normalized.split("/").some((part) => part === ".." || part === "")) return false;
  return allowedImagePrefixes.some((prefix) => normalized.startsWith(prefix)) || allowedPublicRootImage.test(normalized);
}

export function lineNumberAt(text, index) {
  let line = 1;
  for (let cursor = text.indexOf("\n"); cursor !== -1 && cursor < index; cursor = text.indexOf("\n", cursor + 1)) line += 1;
  return line;
}
