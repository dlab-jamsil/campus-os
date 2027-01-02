import { PYTHON_PRACTICE_CLIENT_ID, type PythonPracticeAuthorizationRequest } from "./models";

const BASE64URL = /^[A-Za-z0-9_-]+$/;
const ENCODED_OCTET = /%[0-9A-Fa-f]{2}/;
const PROBE_ORIGIN = "https://return-path.invalid";
// RFC 3986 경로 문자(unreserved, pct-encoded, sub-delims, ':', '@', '/')와 쿼리·fragment 구분자.
// 백엔드가 원문을 java.net.URI로 해석하므로 '[', ']', '|', '{', '}', '^', '`', '"', '<', '>' 같은 문자는 원문에 둘 수 없다.
const RFC3986_REFERENCE = /^(?:[A-Za-z0-9\-._~!$&'()*+,;=:@/?]|%[0-9A-Fa-f]{2})*(?:#(?:[A-Za-z0-9\-._~!$&'()*+,;=:@/?]|%[0-9A-Fa-f]{2})*)?$/;

/** 백엔드 PythonPracticeReturnPath.isSafePath와 같은 규칙. 공백·제어문자·역슬래시, 경로 안의 //, 점 세그먼트를 거부한다. */
const isSafePath = (path: string) => {
  if (!path.startsWith("/") || path.startsWith("//")) return false;
  for (const character of path) {
    const code = character.codePointAt(0)!;
    if (code <= 0x20 || code === 0x7f || character === "\\") return false;
  }
  const pathOnly = path.split(/[?#]/, 1)[0];
  if (pathOnly.includes("//")) return false;
  return pathOnly.split("/").every((segment) => segment !== "." && segment !== "..");
};

/** PP 내부 절대 경로 규칙(백엔드 PythonPracticeReturnPath). 서버가 최종 검증하며 화면은 같은 규칙으로 발급 전에 거른다. */
export const isSafePythonPracticeReturnPath = (value: string) => {
  if (value.length < 1 || value.length > 200) return false;
  // 원문만 URI 문자로 제한한다. 디코딩한 값의 '['(%5B) 같은 문자는 아래 경로 규칙으로 검사한다.
  if (!RFC3986_REFERENCE.test(value)) return false;
  let decoded: string;
  try { decoded = decodeURIComponent(value); } catch { return false; }
  // 한 번 디코딩한 값에 인코딩이 다시 남아 있으면 중첩 인코딩이다.
  if (ENCODED_OCTET.test(decoded)) return false;
  if (!isSafePath(value) || !isSafePath(decoded)) return false;
  try {
    const resolved = new URL(value, PROBE_ORIGIN);
    return resolved.origin === PROBE_ORIGIN && !resolved.username && !resolved.password;
  } catch { return false; }
};

const single = (params: URLSearchParams, name: string) => {
  const values = params.getAll(name);
  return values.length === 1 ? values[0] : null;
};

/** 연결 화면 쿼리를 인가 요청으로 바꾼다. 누락·중복·형식 오류는 어떤 값이 틀렸는지 밝히지 않고 null을 돌려준다. */
export const parsePythonPracticeAuthorizationRequest = (search: string, expected: PythonPracticeAuthorizationRequest["clientId"] = PYTHON_PRACTICE_CLIENT_ID): PythonPracticeAuthorizationRequest | null => {
  const params = new URLSearchParams(search);
  const clientId = single(params, "client_id");
  const state = single(params, "state");
  const codeChallenge = single(params, "code_challenge");
  const codeChallengeMethod = single(params, "code_challenge_method");
  const returnPath = single(params, "return");
  if (clientId !== expected) return null;
  if (clientId === "ai-studio" && (returnPath !== "/" || state?.length !== 43)) return null;
  if (!state || state.length < 43 || state.length > 128 || !BASE64URL.test(state)) return null;
  if (!codeChallenge || codeChallenge.length !== 43 || !BASE64URL.test(codeChallenge)) return null;
  if (codeChallengeMethod !== "S256") return null;
  if (returnPath === null || !isSafePythonPracticeReturnPath(returnPath)) return null;
  return { clientId, state, codeChallenge, codeChallengeMethod, returnPath };
};

const isLoopback = (hostname: string) => hostname === "localhost" || hostname === "127.0.0.1" || hostname === "[::1]";

/** 응답 주소가 설정 조회에서 받은 PP origin의 HTTPS 주소일 때만 이동한다(로컬 개발 루프백은 HTTP 허용). */
export const isTrustedPythonPracticeRedirect = (redirectUrl: string, origin: string | null) => {
  if (!origin) return false;
  try {
    const target = new URL(redirectUrl);
    const expected = new URL(origin);
    if (target.origin !== expected.origin || target.username || target.password) return false;
    return target.protocol === "https:" || (target.protocol === "http:" && isLoopback(target.hostname));
  } catch {
    return false;
  }
};
