import { ApiError, type ApiErrorKind } from "./api-error";

const DEFAULT_TIMEOUT_MS = 10_000;
const REQUEST_ID_HEADER = "x-request-id";

function retryAfterSeconds(value: string | null) {
  if (!value) return undefined;
  const seconds = /^\d+$/.test(value) ? Number(value) : Math.ceil((Date.parse(value) - Date.now()) / 1000);
  return Number.isSafeInteger(seconds) && seconds >= 0 ? seconds : undefined;
}

export type ApiClientOptions = {
  baseUrl: string;
  timeoutMs?: number;
  fetch?: typeof globalThis.fetch;
};

export type ApiRequestOptions = Omit<RequestInit, "body" | "headers" | "signal"> & {
  body?: BodyInit | object | null;
  responseType?: "json" | "blob";
  headers?: HeadersInit;
  signal?: AbortSignal;
  timeoutMs?: number;
};

export type ApiResponse<T> = {
  data: T;
  status: number;
  requestId: string;
  headers: Headers;
};

export type ApiClient = {
  request<T = unknown>(path: string, options?: ApiRequestOptions): Promise<ApiResponse<T>>;
};

const normalizeBaseUrl = (baseUrl: string) => {
  const normalized = baseUrl.trim().replace(/\/+$/, "");
  if (!normalized) throw new Error("API base URL must not be empty.");
  return normalized;
};

const buildUrl = (baseUrl: string, path: string) => {
  if (!path.startsWith("/") || path.startsWith("//")) {
    throw new Error(`API path must be root-relative: ${path}`);
  }
  return `${baseUrl}${path}`;
};

const createRequestId = () => {
  if (typeof globalThis.crypto?.randomUUID === "function") return globalThis.crypto.randomUUID();
  return `web-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
};

const isBodyInit = (body: ApiRequestOptions["body"]): body is BodyInit => {
  if (typeof body === "string") return true;
  if (typeof Blob !== "undefined" && body instanceof Blob) return true;
  if (typeof FormData !== "undefined" && body instanceof FormData) return true;
  if (typeof URLSearchParams !== "undefined" && body instanceof URLSearchParams) return true;
  if (typeof ArrayBuffer !== "undefined" && (body instanceof ArrayBuffer || ArrayBuffer.isView(body))) return true;
  return typeof ReadableStream !== "undefined" && body instanceof ReadableStream;
};

const prepareBody = (body: ApiRequestOptions["body"], headers: Headers) => {
  if (body == null) return undefined;
  if (isBodyInit(body)) return body;
  if (!headers.has("content-type")) headers.set("content-type", "application/json");
  return JSON.stringify(body);
};

const readResponseBody = async (response: Response, requireJson: boolean) => {
  if (response.status === 204 || response.status === 205) return undefined;

  const text = await response.text();
  if (!text) return undefined;

  const contentType = response.headers.get("content-type")?.toLowerCase() ?? "";
  if (!contentType.includes("json")) {
    if (!requireJson) return text;
    throw new ApiError({
      kind: "invalid-response",
      message: "처리 결과를 확인하지 못했어요. 잠시 후 다시 확인해 주세요.",
      status: response.status,
      requestId: response.headers.get(REQUEST_ID_HEADER) ?? undefined,
    });
  }

  try {
    return JSON.parse(text) as unknown;
  } catch (cause) {
    if (!requireJson) return text;
    throw new ApiError({
      kind: "invalid-response",
      message: "처리 결과를 확인하지 못했어요. 잠시 후 다시 확인해 주세요.",
      status: response.status,
      requestId: response.headers.get(REQUEST_ID_HEADER) ?? undefined,
      cause,
    });
  }
};

const getHttpErrorKind = (status: number): ApiErrorKind => {
  if (status === 401) return "unauthorized";
  if (status === 403) return "forbidden";
  if (status === 400 || status === 422) return "validation";
  if (status >= 500) return "server";
  return "http";
};

const getHttpErrorMessage = (kind: ApiErrorKind, status: number) => {
  if (status === 409) return "내용이 바뀌었거나 이미 처리된 작업이에요. 최신 내용을 확인해 주세요.";
  if (status === 404) return "찾는 내용이 없어요. 목록을 다시 불러와 확인해 주세요.";
  if (status === 429) return "잠시 쉬었다가 다시 시도해 주세요.";
  switch (kind) {
    case "unauthorized": return "로그인 상태를 확인할 수 없어요. 다시 로그인해 주세요.";
    case "forbidden": return "이 작업을 할 수 있는 권한이 없어요. 관리자에게 확인해 주세요.";
    case "validation": return "입력한 내용을 확인해 주세요.";
    case "server": return "지금은 작업을 마칠 수 없어요. 잠시 후 다시 시도해 주세요.";
    default: return "작업을 마치지 못했어요. 잠시 후 다시 시도해 주세요.";
  }
};

export const createApiClient = ({
  baseUrl,
  timeoutMs: defaultTimeoutMs = DEFAULT_TIMEOUT_MS,
  fetch: fetchImplementation = globalThis.fetch,
}: ApiClientOptions): ApiClient => {
  const normalizedBaseUrl = normalizeBaseUrl(baseUrl);
  if (typeof fetchImplementation !== "function") throw new Error("Fetch API is not available.");
  if (!Number.isFinite(defaultTimeoutMs) || defaultTimeoutMs <= 0) {
    throw new Error("API timeout must be a positive number.");
  }

  return {
    async request<T>(path: string, options: ApiRequestOptions = {}): Promise<ApiResponse<T>> {
      const { body, headers: headerInput, signal, responseType = "json", timeoutMs = defaultTimeoutMs, ...requestInit } = options;
      if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new Error("API timeout must be a positive number.");

      const headers = new Headers(headerInput);
      const outgoingRequestId = headers.get(REQUEST_ID_HEADER) ?? createRequestId();
      headers.set(REQUEST_ID_HEADER, outgoingRequestId);
      if (!headers.has("accept")) headers.set("accept", "application/json");
      const url = buildUrl(normalizedBaseUrl, path);
      const preparedBody = prepareBody(body, headers);

      const requestController = new AbortController();
      let timedOut = false;
      const abortFromCaller = () => requestController.abort(signal?.reason);
      if (signal?.aborted) abortFromCaller();
      else signal?.addEventListener("abort", abortFromCaller, { once: true });

      const timeoutHandle = globalThis.setTimeout(() => {
        timedOut = true;
        requestController.abort(new DOMException("Request timed out", "TimeoutError"));
      }, timeoutMs);

      try {
        const response = await fetchImplementation(url, {
          ...requestInit,
          body: preparedBody,
          headers,
          signal: requestController.signal,
        });
        const responseRequestId = response.headers.get(REQUEST_ID_HEADER) ?? outgoingRequestId;
        const data = response.ok && responseType === "blob" ? await response.blob() : await readResponseBody(response, response.ok);

        if (!response.ok) {
          const kind = getHttpErrorKind(response.status);
          throw new ApiError({
            kind,
            message: getHttpErrorMessage(kind, response.status),
            status: response.status,
            retryAfterSeconds: response.status === 429 ? retryAfterSeconds(response.headers.get("Retry-After")) : undefined,
            requestId: responseRequestId,
            details: data,
          });
        }

        return { data: data as T, status: response.status, requestId: responseRequestId, headers: response.headers };
      } catch (cause) {
        if (cause instanceof ApiError) throw cause;
        if (timedOut) {
          throw new ApiError({ kind: "timeout", message: "응답이 늦어지고 있어요. 처리 여부를 확인한 뒤 다시 시도해 주세요.", requestId: outgoingRequestId, cause });
        }
        if (signal?.aborted) {
          throw new ApiError({ kind: "aborted", message: "요청이 취소되었습니다.", requestId: outgoingRequestId, cause });
        }
        throw new ApiError({ kind: "network", message: "연결하지 못했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.", requestId: outgoingRequestId, cause });
      } finally {
        globalThis.clearTimeout(timeoutHandle);
        signal?.removeEventListener("abort", abortFromCaller);
      }
    },
  };
};
