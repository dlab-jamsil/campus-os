import type { ApiClient, ApiRequestOptions } from "../../../shared/api/api-client";
import { parseAccountResponseDto, parseTokenResponseDto, type LoginRequestDto } from "./auth-dto";
import { mapAuthenticatedAccount, mapTokenResponse, type AuthenticatedAccount, type SessionTokens } from "./auth-mapper";

// Authentication can be the first request to a sleeping API instance.
const AUTH_TIMEOUT_MS = 45_000;

export const loginAccount = async (client: ApiClient, credentials: LoginRequestDto): Promise<SessionTokens> => {
  const response = await client.request("/v1/auth/login", { method: "POST", body: credentials, timeoutMs: AUTH_TIMEOUT_MS });
  return mapTokenResponse(parseTokenResponseDto(response.data));
};

export const refreshAccount = async (client: ApiClient, refreshToken: string): Promise<SessionTokens> => {
  const response = await client.request("/v1/auth/refresh", { method: "POST", body: { refreshToken }, timeoutMs: AUTH_TIMEOUT_MS });
  return mapTokenResponse(parseTokenResponseDto(response.data));
};

export const logoutAccount = async (client: ApiClient, refreshToken: string): Promise<void> => {
  await client.request("/v1/auth/logout", { method: "POST", body: { refreshToken } });
};

export const getCurrentAccount = async (
  client: ApiClient,
  accessToken: string,
  options: Omit<ApiRequestOptions, "headers"> = {},
): Promise<AuthenticatedAccount> => {
  const response = await client.request("/v1/accounts/me", {
    ...options,
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return mapAuthenticatedAccount(parseAccountResponseDto(response.data));
};

export const studentSession = async (client: ApiClient, action: "start" | "resume" | "logout", body: { refreshToken?: string; sessionId?: string } = {}) => {
  const { data } = await client.request<{ sessionId: string; accessToken?: string } | undefined>(
    "/v1/student-session/" + action, { method: "POST", body, timeoutMs: AUTH_TIMEOUT_MS, redirect: "error" },
  );
  if (data === undefined && action !== "start") return null;
  if (!data || !/^[a-f0-9]{64}$/.test(data.sessionId) || (action === "resume" && !data.accessToken)) {
    throw new Error("학생 로그인 정보를 확인할 수 없습니다.");
  }
  return data;
};
