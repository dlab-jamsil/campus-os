import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LoginRequestDto } from "../../entities/session/api/auth-dto";
import type { AuthenticatedAccount } from "../../entities/session/api/auth-mapper";
import type { ChangePasswordInput } from "../../entities/account/api/current-account-repository";
import { apiClient, apiBaseUrl } from "../../shared/api/api-config";
import { isApiError } from "../../shared/api/api-error";
import { SessionExpiredError, SessionService } from "./model/session-service";
import { createSessionRefreshTokenStore } from "./model/session-token-store";

export type SessionPhase = "restoring" | "anonymous" | "password-change-required" | "authenticated";

export const sharedStudentLogin = import.meta.env.VITE_STUDENT_SSO === "true" &&
  import.meta.env.VITE_CAMPUS_ORIGIN === window.location.origin && apiBaseUrl === "/api";

export function useSession() {
  const service = useMemo(() => new SessionService(apiClient, createSessionRefreshTokenStore(), sharedStudentLogin), []);
  const [phase, setPhase] = useState<SessionPhase>("restoring");
  const [account, setAccount] = useState<AuthenticatedAccount | null>(null);
  const [notice, setNotice] = useState("");
  const lastRevalidationAt = useRef(0);

  useEffect(() => service.subscribeToExpiration(() => {
    setAccount(null);
    setPhase("anonymous");
    setNotice("로그인 시간이 만료되었습니다. 다시 로그인해 주세요.");
  }), [service]);

  useEffect(() => service.subscribeToAccount((currentAccount) => {
    setAccount(currentAccount);
    setPhase(currentAccount.temporaryPassword ? "password-change-required" : "authenticated");
  }), [service]);

  useEffect(() => {
    let active = true;
    service.restore()
      .then((restoredAccount) => {
        if (!active) return;
        setAccount(restoredAccount);
        setPhase(restoredAccount?.temporaryPassword ? "password-change-required" : restoredAccount ? "authenticated" : "anonymous");
      })
      .catch((error: unknown) => {
        if (!active) return;
        setAccount(null);
        setPhase("anonymous");
        setNotice(error instanceof SessionExpiredError
          ? error.message
          : "세션을 복원하지 못했습니다. 네트워크를 확인한 뒤 다시 로그인해 주세요.");
      });
    return () => { active = false; };
  }, [service]);

  useEffect(() => {
    if (phase !== "authenticated" || !account) return;
    const revalidate = () => {
      if (document.visibilityState === "hidden") return;
      const now = Date.now();
      if (now - lastRevalidationAt.current < 30_000) return;
      lastRevalidationAt.current = now;
      void service.revalidateAccount().catch(() => undefined);
    };
    window.addEventListener("focus", revalidate);
    document.addEventListener("visibilitychange", revalidate);
    return () => {
      window.removeEventListener("focus", revalidate);
      document.removeEventListener("visibilitychange", revalidate);
    };
  }, [account, phase, service]);

  useEffect(() => {
    if (!sharedStudentLogin || phase === "restoring") return;
    let active = true;
    let pending = false;
    const sync = async () => {
      if (pending || document.hidden) return;
      pending = true;
      try {
        const changed = await service.browserChanged();
        if (active && changed) window.location.reload();
      } catch {
        if (active && account?.role === "student") window.location.reload();
      } finally { pending = false; }
    };
    const timer = window.setInterval(sync, 30000);
    window.addEventListener("focus", sync);
    window.addEventListener("pageshow", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", sync);
      window.removeEventListener("pageshow", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [account, phase, service]);

  const login = useCallback(async (credentials: LoginRequestDto) => {
    setNotice("");
    try {
      const result = await service.login(credentials);
      setAccount(result.account);
      setPhase(result.passwordChangeRequired || result.account.temporaryPassword ? "password-change-required" : "authenticated");
      lastRevalidationAt.current = 0;
    } catch (error) {
      if (isApiError(error) && error.kind === "forbidden") {
        setNotice("계정 권한을 확인할 수 없습니다. 캠퍼스 관리자에게 문의해 주세요.");
      }
      throw error;
    }
  }, [service]);

  const logout = useCallback(async (message = "") => {
    try { await service.logout(); }
    catch {
      window.alert("로그아웃하지 못했습니다. 네트워크를 확인하고 다시 시도해 주세요.");
      return;
    }
    setAccount(null);
    setPhase("anonymous");
    setNotice(message);
    lastRevalidationAt.current = 0;
  }, [service]);

  const changePassword = useCallback(async (input: ChangePasswordInput) => {
    setNotice("");
    await service.changePassword(input);
    setAccount(null);
    setPhase("anonymous");
    lastRevalidationAt.current = 0;
    setNotice("비밀번호를 변경했습니다. 새 비밀번호로 다시 로그인해 주세요.");
  }, [service]);

  return { account, changePassword, login, logout, notice, phase, service };
}
