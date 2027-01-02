import type { LoginRequestDto } from "../../../entities/session/api/auth-dto";
import { changeCurrentAccountPassword, type ChangePasswordInput } from "../../../entities/account/api/current-account-repository";
import {
  getCurrentAccount,
  loginAccount,
  logoutAccount,
  refreshAccount,
  studentSession,
} from "../../../entities/session/api/auth-api";
import type { AuthenticatedAccount, SessionTokens } from "../../../entities/session/api/auth-mapper";
import type { ApiClient, ApiRequestOptions, ApiResponse } from "../../../shared/api/api-client";
import { isApiError } from "../../../shared/api/api-error";
import type { RefreshTokenStore } from "./session-token-store";

export class SessionExpiredError extends Error {
  constructor() {
    super("로그인 시간이 만료되었습니다. 다시 로그인해 주세요.");
    this.name = "SessionExpiredError";
  }
}

export type SessionLoginResult = {
  account: AuthenticatedAccount;
  passwordChangeRequired: boolean;
};

export class SessionService {
  private accessToken: string | null = null;
  private sessionId: string | null = null;
  private generation = 0;
  private refreshPromise: { generation: number; promise: Promise<string> } | null = null;
  private revalidatePromise: { generation: number; promise: Promise<AuthenticatedAccount> } | null = null;
  private restorePromise: Promise<AuthenticatedAccount | null> | null = null;
  private readonly expirationListeners = new Set<() => void>();
  private readonly accountListeners = new Set<(account: AuthenticatedAccount) => void>();

  constructor(private readonly client: ApiClient, private readonly refreshTokens: RefreshTokenStore, private readonly shared = false) {}

  async browserChanged() {
    if (!this.shared || this.refreshTokens.read()) return false;
    const generation = this.generation;
    const current = await studentSession(this.client, "resume");
    return generation === this.generation && (current?.sessionId ?? null) !== this.sessionId;
  }

  subscribeToExpiration(listener: () => void) {
    this.expirationListeners.add(listener);
    return () => { this.expirationListeners.delete(listener); };
  }

  subscribeToAccount(listener: (account: AuthenticatedAccount) => void) {
    this.accountListeners.add(listener);
    return () => { this.accountListeners.delete(listener); };
  }

  async login(credentials: LoginRequestDto): Promise<SessionLoginResult> {
    const generation = this.invalidateSession();
    const tokens = await loginAccount(this.client, credentials);
    if (generation !== this.generation) throw new SessionExpiredError();
    try {
      const account = await getCurrentAccount(this.client, tokens.accessToken);
      if (generation !== this.generation) throw new SessionExpiredError();
      if (this.shared && account.role === "student" && !tokens.passwordChangeRequired && !account.temporaryPassword) {
        const started = await studentSession(this.client, "start", { refreshToken: tokens.refreshToken });
        if (generation !== this.generation || !started) throw new SessionExpiredError();
        this.sessionId = started.sessionId;
        await this.refreshAccessToken();
      } else {
        if (this.shared) await studentSession(this.client, "logout");
        if (generation !== this.generation) throw new SessionExpiredError();
        this.applyTokens(tokens);
      }
      return { account, passwordChangeRequired: tokens.passwordChangeRequired };
    } catch (error) {
      if (generation === this.generation) this.invalidateSession();
      throw error;
    }
  }

  restore(): Promise<AuthenticatedAccount | null> {
    if (this.restorePromise) return this.restorePromise;
    this.restorePromise = this.restoreSession().finally(() => {
      this.restorePromise = null;
    });
    return this.restorePromise;
  }

  async logout(): Promise<void> {
    const refreshToken = this.refreshTokens.read();
    if (this.sessionId) await studentSession(this.client, "logout", { sessionId: this.sessionId });
    this.invalidateSession();
    // 탭 전용 토큰은 이미 지웠으므로 서버 응답이 늦어도 다음 로그인을 막지 않는다.
    if (refreshToken) void logoutAccount(this.client, refreshToken).catch(() => {});
  }

  async changePassword(input: ChangePasswordInput): Promise<void> {
    const generation = this.generation;
    await changeCurrentAccountPassword(this, input);
    if (generation !== this.generation) throw new SessionExpiredError();
    this.invalidateSession();
  }

  async request<T>(path: string, options: ApiRequestOptions = {}): Promise<ApiResponse<T>> {
    if (!this.accessToken) throw new SessionExpiredError();
    const generation = this.generation;
    const accessToken = this.accessToken;
    try {
      return await this.requestWithAccess<T>(path, options, accessToken);
    } catch (error) {
      if (generation !== this.generation) throw new SessionExpiredError();
      if (isApiError(error) && error.kind === "forbidden") {
        await this.revalidateAfterForbidden();
        throw error;
      }
      if (!isApiError(error) || error.kind !== "unauthorized") throw error;
    }

    const nextAccessToken = await this.refreshAccessToken();
    if (generation !== this.generation) throw new SessionExpiredError();
    try {
      return await this.requestWithAccess<T>(path, options, nextAccessToken);
    } catch (error) {
      if (generation !== this.generation) throw new SessionExpiredError();
      if (isApiError(error) && error.kind === "unauthorized") throw this.expire();
      if (isApiError(error) && error.kind === "forbidden") {
        await this.revalidateAfterForbidden();
      }
      throw error;
    }
  }

  revalidateAccount(): Promise<AuthenticatedAccount> {
    if (this.revalidatePromise?.generation === this.generation) return this.revalidatePromise.promise;
    if (!this.accessToken) return Promise.reject(new SessionExpiredError());
    const generation = this.generation;
    const accessToken = this.accessToken;
    const promise = this.loadCurrentAccount(generation, accessToken)
      .then((account) => {
        if (generation !== this.generation) throw new SessionExpiredError();
        this.accountListeners.forEach((listener) => listener(account));
        return account;
      })
      .finally(() => {
        if (this.revalidatePromise?.promise === promise) this.revalidatePromise = null;
      });
    this.revalidatePromise = { generation, promise };
    return promise;
  }

  private async restoreSession(): Promise<AuthenticatedAccount | null> {
    const generation = this.generation;
    if (!this.refreshTokens.read()) {
      if (!this.shared) return null;
      const current = await studentSession(this.client, "resume");
      if (generation !== this.generation || !current?.accessToken) return null;
      this.sessionId = current.sessionId;
      this.accessToken = current.accessToken;
    }
    const accessToken = this.accessToken ?? await this.refreshAccessToken();
    try {
      const account = await getCurrentAccount(this.client, accessToken);
      if (generation !== this.generation) throw new SessionExpiredError();
      // A tab opened before rollout must never overwrite a newer browser login.
      if (this.shared && !this.sessionId && account.role === "student" && !account.temporaryPassword) {
        const legacy = this.refreshTokens.read();
        this.invalidateSession();
        if (legacy) void logoutAccount(this.client, legacy).catch(() => {});
        return this.restoreSession();
      }
      return account;
    } catch (error) {
      if (generation !== this.generation) throw new SessionExpiredError();
      if (isApiError(error) && error.kind === "unauthorized") throw this.expire();
      throw error;
    }
  }

  private refreshAccessToken(): Promise<string> {
    if (this.refreshPromise?.generation === this.generation) return this.refreshPromise.promise;
    const refreshToken = this.refreshTokens.read();
    if (!refreshToken && !this.sessionId) return Promise.reject(this.expire());
    const generation = this.generation;

    const promise = (refreshToken ? refreshAccount(this.client, refreshToken)
      : studentSession(this.client, "resume"))
      .then((tokens) => {
        if (generation !== this.generation) throw new SessionExpiredError();
        if (!tokens?.accessToken) throw this.expire();
        if ("sessionId" in tokens) {
          if (tokens.sessionId !== this.sessionId) throw this.expire();
          this.accessToken = tokens.accessToken;
        } else this.applyTokens(tokens);
        return tokens.accessToken;
      })
      .catch((error: unknown) => {
        if (generation !== this.generation) throw new SessionExpiredError();
        if (isApiError(error) && (error.kind === "unauthorized" || error.kind === "forbidden")) throw this.expire();
        throw error;
      })
      .finally(() => {
        if (this.refreshPromise?.promise === promise) this.refreshPromise = null;
      });
    this.refreshPromise = { generation, promise };
    return promise;
  }

  private async loadCurrentAccount(generation: number, accessToken: string) {
    try {
      return await getCurrentAccount(this.client, accessToken);
    } catch (error) {
      if (!isApiError(error) || error.kind !== "unauthorized") throw error;
    }
    if (generation !== this.generation) throw new SessionExpiredError();
    const nextAccessToken = await this.refreshAccessToken();
    if (generation !== this.generation) throw new SessionExpiredError();
    try {
      return await getCurrentAccount(this.client, nextAccessToken);
    } catch (error) {
      if (generation !== this.generation) throw new SessionExpiredError();
      if (isApiError(error) && error.kind === "unauthorized") throw this.expire();
      throw error;
    }
  }

  private async revalidateAfterForbidden() {
    try {
      await this.revalidateAccount();
    } catch (error) {
      if (error instanceof SessionExpiredError) throw error;
      // Preserve the original 403 when account revalidation is temporarily unavailable.
    }
  }

  private requestWithAccess<T>(path: string, options: ApiRequestOptions, accessToken: string) {
    const headers = new Headers(options.headers);
    headers.set("authorization", `Bearer ${accessToken}`);
    return this.client.request<T>(path, { ...options, headers });
  }

  private applyTokens(tokens: SessionTokens) {
    this.refreshTokens.write(tokens.refreshToken);
    this.accessToken = tokens.accessToken;
  }

  private invalidateSession() {
    this.generation += 1;
    this.sessionId = null;
    this.accessToken = null;
    this.refreshTokens.clear();
    this.refreshPromise = null;
    this.revalidatePromise = null;
    return this.generation;
  }

  private expire() {
    this.invalidateSession();
    this.expirationListeners.forEach((listener) => listener());
    return new SessionExpiredError();
  }
}
