/** 국내 문자 길이. 단문(SMS)은 90byte, 장문(LMS)은 2,000byte까지다. */
export const SMS_MAX_BYTES = 90;
export const LMS_MAX_BYTES = 2000;

/**
 * 서버(`common.text.MessageLength`, KS X 1001 계열)와 같은 규칙을 따르는 근사치: ASCII는 1byte, 그 밖의 BMP 문자(한글·전각
 * 기호)는 2byte, 이모지처럼 BMP 밖의 문자는 UTF-8 4byte로 센다. 변수는 치환 전 글자 그대로 센다. 발송 가능 여부는 서버가 정한다.
 */
export function messageBytes(content: string) {
  let total = 0;
  for (const character of content) {
    const code = character.codePointAt(0) ?? 0;
    total += code < 0x80 ? 1 : code > 0xffff ? 4 : 2;
  }
  return total;
}

export const messageTypeOf = (bytes: number) => bytes > SMS_MAX_BYTES ? "LMS" as const : "SMS" as const;
