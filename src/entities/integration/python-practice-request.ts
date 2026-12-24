import { PYTHON_PRACTICE_CLIENT_ID, type PythonPracticeAuthorizationRequest } from "./models";

const BASE64URL = /^[A-Za-z0-9_-]+$/;
const ENCODED_OCTET = /%[0-9A-Fa-f]{2}/;
const CONTROL_CHARACTER = /[\u0000-\u001F\u007F]/;
const PROBE_ORIGIN = "https://return-path.invalid";

/** PP 내부 절대 경로 규칙. 서버가 최종 검증하며 화면은 명백히 잘못된 요청을 발급 전에 거른다. */
export const isSafePythonPracticeReturnPath = (value: string) => {
  if (value.length < 1 || value.length > 200) return false;
  let decoded: string;
  try { decoded = decodeURIComponent(value); } catch { return false; }
  // 한 번 디코딩한 값에 인코딩이 다시 남아 있으면 중첩 인코딩이다.
  if (ENCODED_OCTET.test(decoded)) return false;
  return [value, decoded].every((path) => {
    if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\") || CONTROL_CHARACTER.test(path)) return false;
    if (path.split(/[?#]/, 1)[0].split("/").some((segment) => segment === "..")) return false;
    try { return new URL(path, PROBE_ORIGIN).origin === PROBE_ORIGIN; } catch { return false; }
  });
};

const single = (params: URLSearchParams, name: string) => {
  const values = params.getAll(name);
  return values.length === 1 ? values[0] : null;
};

/** 연결 화면 쿼리를 인가 요청으로 바꾼다. 누락·중복·형식 오류는 어떤 값이 틀렸는지 밝히지 않고 null을 돌려준다. */
export const parsePythonPracticeAuthorizationRequest = (search: string): PythonPracticeAuthorizationRequest | null => {
  const params = new URLSearchParams(search);
  const clientId = single(params, "client_id");
  const state = single(params, "state");
  const codeChallenge = single(params, "code_challenge");
  const codeChallengeMethod = single(params, "code_challenge_method");
  const returnPath = single(params, "return");
  if (clientId !== PYTHON_PRACTICE_CLIENT_ID) return null;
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
