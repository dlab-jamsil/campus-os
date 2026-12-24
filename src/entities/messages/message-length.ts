/** 국내 문자 길이. 단문(SMS)은 90byte, 장문(LMS)은 2,000byte까지다. */
export const SMS_MAX_BYTES = 90;
export const LMS_MAX_BYTES = 2000;

let cp949: Set<number> | null = null;

/**
 * CP949(x-windows-949)로 2byte 표현할 수 있는 문자 집합. 브라우저·Node의 `euc-kr` 디코더(WHATWG, windows-949 색인)로
 * 모든 2byte 조합을 한 번 풀어 만든다. 표현할 수 없는 조합은 U+FFFD가 되므로 제외한다.
 */
function cp949Characters() {
  if (cp949) return cp949;
  const trails: number[] = [];
  for (let byte = 0x41; byte <= 0xfe; byte += 1) if (byte <= 0x5a || (byte >= 0x61 && byte <= 0x7a) || byte >= 0x81) trails.push(byte);
  const bytes: number[] = [];
  for (let lead = 0x81; lead <= 0xfe; lead += 1) for (const trail of trails) bytes.push(lead, trail);
  const decoded = new TextDecoder("euc-kr").decode(new Uint8Array(bytes));
  cp949 = new Set();
  for (const character of decoded) {
    const code = character.codePointAt(0) ?? 0;
    if (code >= 0x80 && code !== 0xfffd) cp949.add(code);
  }
  return cp949;
}

const utf8Length = (code: number) => code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;

/**
 * 서버(`common.text.MessageLength`)와 같은 규칙: 코드 포인트마다 CP949로 표현할 수 있으면 그 byte 수(ASCII 1, 한글·전각 2),
 * 없으면(이모지·일부 기호) UTF-8 byte 수를 더한다. 변수는 치환 전 글자 그대로 센다. 발송 가능 여부는 서버가 정한다.
 */
export function messageBytes(content: string) {
  let total = 0;
  for (const character of content) {
    const code = character.codePointAt(0) ?? 0;
    total += code < 0x80 ? 1 : cp949Characters().has(code) ? 2 : utf8Length(code);
  }
  return total;
}

export const messageTypeOf = (bytes: number) => bytes > SMS_MAX_BYTES ? "LMS" as const : "SMS" as const;
