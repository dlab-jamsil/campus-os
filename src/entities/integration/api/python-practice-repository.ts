import type { ApiClient } from "../../../shared/api/api-client";
import { isApiError } from "../../../shared/api/api-error";
import { asBoolean, asNonNegativeInteger, asNullableString, asRecord, asString } from "../../../shared/api/wire-contract";
import type { PythonPracticeAuthorization, PythonPracticeAuthorizationRequest, PythonPracticeDenial, PythonPracticeIntegration } from "../models";

export type PythonPracticeRequester = Pick<ApiClient, "request">;

const basePath = (client: PythonPracticeAuthorizationRequest["clientId"]) => client === "ai-studio" ? "/v1/integrations/ai-studio" : "/v1/integrations/python-practice";

const optionalString = (value: unknown, path: string) => value === undefined ? null : asNullableString(value, path);

export const parsePythonPracticeIntegrationDto = (value: unknown): PythonPracticeIntegration => {
  const record = asRecord(value);
  return {
    enabled: asBoolean(record.enabled, "response.enabled"),
    origin: optionalString(record.origin, "response.origin"),
    allowed: asBoolean(record.allowed, "response.allowed"),
    reasonCode: optionalString(record.reasonCode, "response.reasonCode"),
  };
};

export const parsePythonPracticeAuthorizationDto = (value: unknown): PythonPracticeAuthorization => {
  const record = asRecord(value);
  return {
    redirectUrl: asString(record.redirectUrl, "response.redirectUrl"),
    expiresInSeconds: asNonNegativeInteger(record.expiresInSeconds, "response.expiresInSeconds"),
  };
};

export const getPythonPracticeIntegration = async (requester: PythonPracticeRequester, signal?: AbortSignal, client: PythonPracticeAuthorizationRequest["clientId"] = "python-practice") => {
  const response = await requester.request(basePath(client), { signal, cache: "no-store" });
  return parsePythonPracticeIntegrationDto(response.data);
};

/** 일회용 인가 코드를 발급받는다. 같은 요청을 다시 보내면 새 코드가 발급되므로 호출한 화면이 중복 요청을 막는다. */
export const createPythonPracticeAuthorization = async (requester: PythonPracticeRequester, request: PythonPracticeAuthorizationRequest, signal?: AbortSignal) => {
  const response = await requester.request(`${basePath(request.clientId)}/authorizations`, {
    method: "POST",
    cache: "no-store",
    body: {
      clientId: request.clientId,
      state: request.state,
      codeChallenge: request.codeChallenge,
      codeChallengeMethod: request.codeChallengeMethod,
      returnPath: request.returnPath,
    },
    signal,
  });
  return parsePythonPracticeAuthorizationDto(response.data);
};

const errorCode = (cause: unknown) => {
  if (!isApiError(cause) || !cause.details || typeof cause.details !== "object") return null;
  const code = (cause.details as { code?: unknown }).code;
  return typeof code === "string" ? code : null;
};

/** 설정 조회의 reasonCode 또는 발급 오류를 안내할 거부 사유로 바꾼다. 재시도할 오류는 null이다. */
export const pythonPracticeDenialFromCode = (code: string | null): PythonPracticeDenial | null => {
  switch (code) {
    case "INTEGRATION_ROLE_NOT_ALLOWED": return "role-not-allowed";
    case "INTEGRATION_CAMPUS_NOT_ALLOWED": return "campus-not-allowed";
    case "PASSWORD_CHANGE_REQUIRED": return "password-change-required";
    case "INTEGRATION_DISABLED": return "disabled";
    case "INTEGRATION_RATE_LIMITED": return "rate-limited";
    case "INTEGRATION_REQUEST_INVALID": return "invalid-request";
    default: return null;
  }
};

export const pythonPracticeDenialFromError = (cause: unknown): PythonPracticeDenial | null => {
  const fromCode = pythonPracticeDenialFromCode(errorCode(cause));
  if (fromCode) return fromCode;
  if (!isApiError(cause)) return null;
  if (cause.status === 404) return "disabled";
  if (cause.status === 429) return "rate-limited";
  if (cause.status === 400) return "invalid-request";
  // 코드 없는 403은 연동 자격 거부로 본다(연결 API의 403은 역할·캠퍼스·임시 비밀번호뿐이다).
  if (cause.status === 403) return "role-not-allowed";
  return null;
};
