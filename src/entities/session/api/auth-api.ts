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
