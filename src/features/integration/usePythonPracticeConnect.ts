import { useCallback, useEffect, useRef, useState } from "react";
import { createPythonPracticeAuthorization, getPythonPracticeIntegration, pythonPracticeDenialFromCode, pythonPracticeDenialFromError, type PythonPracticeRequester } from "../../entities/integration/api/python-practice-repository";
import type { PythonPracticeAuthorizationRequest, PythonPracticeDenial } from "../../entities/integration/models";
import { isTrustedPythonPracticeRedirect } from "../../entities/integration/python-practice-request";
import { isApiError } from "../../shared/api/api-error";

export type PythonPracticeConnectState =
  | { status: "idle" }
  | { status: "checking" }
  | { status: "redirecting" }
  /** 이동한 뒤 뒤로 가기로 돌아온 화면. 쓴 코드를 다시 쓰지 않고 사용자가 새로 시작한다. */
  | { status: "paused" }
  | { status: "denied"; reason: PythonPracticeDenial; retryAfterSeconds?: number }
  | { status: "failed"; error: Error };

/** 응답 주소가 등록된 PP 주소가 아닐 때. 받은 주소는 메시지에 넣지 않는다. */
export class UntrustedRedirectError extends Error {
  constructor() {
    super("Python 연습 주소를 확인하지 못했어요. 캠퍼스 관리자에게 알려 주세요.");
    this.name = "UntrustedRedirectError";
  }
}

const defaultNavigate = (url: string) => window.location.replace(url);

/**
 * 설정 조회 → 인가 코드 발급 → 등록된 PP 주소로 이동한다.
 * 진행 중이거나 이동을 시작한 뒤에는 다시 발급하지 않는다(중복 클릭·StrictMode 재실행 방지).
 */
export function usePythonPracticeConnect(requester: PythonPracticeRequester | null, request: PythonPracticeAuthorizationRequest | null, navigate: (url: string) => void = defaultNavigate) {
  const [state, setState] = useState<PythonPracticeConnectState>({ status: "idle" });
  const inFlight = useRef(false);
  const generation = useRef(0);

  const connect = useCallback(async () => {
    if (!requester || !request || inFlight.current) return;
    inFlight.current = true;
    const current = ++generation.current;
    const publish = (next: PythonPracticeConnectState) => { if (current === generation.current) setState(next); };
    publish({ status: "checking" });
    let leaving = false;
    try {
      const integration = await getPythonPracticeIntegration(requester, undefined, request.clientId);
      if (!integration.enabled) return publish({ status: "denied", reason: "disabled" });
      if (!integration.allowed) return publish({ status: "denied", reason: pythonPracticeDenialFromCode(integration.reasonCode) ?? "role-not-allowed" });
      // 설정 조회 중에 화면이 무효화(뒤로 가기 복귀·계정 변경·언마운트)됐으면 발급하지 않는다.
      if (current !== generation.current) return;
      const authorization = await createPythonPracticeAuthorization(requester, request);
      if (!isTrustedPythonPracticeRedirect(authorization.redirectUrl, integration.origin)) throw new UntrustedRedirectError();
      if (current !== generation.current) return;
      if (request.clientId === "ai-studio") {
        const url = new URL(authorization.redirectUrl);
        if (url.pathname !== "/campus/callback" || url.hash || url.searchParams.get("state") !== request.state || !/^[A-Za-z0-9_-]{43}$/.test(url.searchParams.get("code") ?? "")) throw new UntrustedRedirectError();
      }
      leaving = true;
      publish({ status: "redirecting" });
      navigate(authorization.redirectUrl);
    } catch (cause) {
      const reason = pythonPracticeDenialFromError(cause);
      if (reason) return publish({ status: "denied", reason, retryAfterSeconds: isApiError(cause) ? cause.retryAfterSeconds : undefined });
      publish({ status: "failed", error: cause instanceof Error ? cause : new Error("Python 연습으로 이동하지 못했어요.") });
    } finally {
      // 이동을 시작한 뒤에는 뒤로 가기 전까지 다시 발급하지 않는다. 무효화된 이전 요청은 새 요청의 잠금을 풀지 않는다.
      if (!leaving && current === generation.current) inFlight.current = false;
    }
  }, [navigate, request, requester]);

  // 로그인 계정이 바뀌거나 로그아웃하면 이전 결과를 버린다. 같은 입력의 StrictMode 재실행은 무시한다.
  const inputs = useRef({ request, requester });
  useEffect(() => {
    if (inputs.current.request === request && inputs.current.requester === requester) return;
    inputs.current = { request, requester };
    generation.current += 1;
    inFlight.current = false;
    setState({ status: "idle" });
  }, [request, requester]);

  // 언마운트하면 진행 중인 요청을 무효화한다. StrictMode의 재마운트에서는 idle로 돌아가 한 번 더 시작하며,
  // 무효화된 첫 요청은 설정 조회 뒤 발급 전에 멈추므로 코드는 한 번만 발급된다.
  useEffect(() => () => {
    generation.current += 1;
    inFlight.current = false;
    setState({ status: "idle" });
  }, []);

  useEffect(() => {
    if (state.status === "idle" && requester && request) void connect();
  }, [connect, request, requester, state.status]);

  // bfcache로 돌아오면 이동 중 표시에 머물지 않게 하고, 다시 이동할지는 사용자가 고른다.
  useEffect(() => {
    const restore = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      generation.current += 1;
      inFlight.current = false;
      setState({ status: "paused" });
    };
    window.addEventListener("pageshow", restore);
    return () => window.removeEventListener("pageshow", restore);
  }, []);

  return { state, retry: connect, isPending: state.status === "checking" || state.status === "redirecting" };
}
