import type { PythonPracticeIntegration } from "./models";
import { isSafePythonPracticeReturnPath } from "./python-practice-request";

export type PracticeLaunch = { origin: string; data: PythonPracticeIntegration | "failed" | null | undefined } | null;

export function practiceLink(href: string | undefined, launch?: PracticeLaunch) {
  if (!launch || !href || !URL.canParse(href)) return null;
  const url = new URL(href);
  if (url.protocol !== "https:" || url.origin !== launch.origin || url.username || url.password) return null;
  const { data } = launch;
  if (data === undefined) return { message: "로그인 확인 중" };
  if (data === "failed") return { message: "로그인을 확인하지 못했어요. 새로고침해 주세요." };
  if (!data?.enabled || data.origin !== url.origin) return null;
  if (!data.allowed) {
    if (data.reasonCode === "PASSWORD_CHANGE_REQUIRED") return { message: "비밀번호를 먼저 바꿔 주세요." };
    if (data.reasonCode === "INTEGRATION_CAMPUS_NOT_ALLOWED") return { message: "이 캠퍼스는 아직 Python 연습과 연결되지 않았어요." };
    return { message: "이 계정으로는 Python 연습을 이용할 수 없어요." };
  }
  const path = url.pathname + url.search + url.hash;
  if (!isSafePythonPracticeReturnPath(path) || url.pathname.startsWith("/sso/")) return { message: "연습 주소를 선생님에게 확인해 주세요." };
  const start = new URL("/sso/campus/start", url.origin);
  start.searchParams.set("return", path);
  return { href: start.href };
}
