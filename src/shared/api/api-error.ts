export type ApiErrorKind =
  | "unauthorized"
  | "forbidden"
  | "validation"
  | "server"
  | "http"
  | "invalid-response"
  | "network"
  | "timeout"
  | "aborted";

export type ApiErrorOptions = {
  kind: ApiErrorKind;
  message: string;
  status?: number;
  retryAfterSeconds?: number;
  requestId?: string;
  details?: unknown;
  cause?: unknown;
};

/**
 * Transport failures normalized for repositories and UI error boundaries.
 * `details` is untrusted server data and must not be rendered without validation.
 */
export class ApiError extends Error {
  readonly kind: ApiErrorKind;
  readonly status?: number;
  readonly retryAfterSeconds?: number;
  readonly requestId?: string;
  readonly details?: unknown;
  readonly cause?: unknown;

  constructor({ kind, message, status, retryAfterSeconds, requestId, details, cause }: ApiErrorOptions) {
    super(message);
    this.name = "ApiError";
    this.kind = kind;
    this.status = status;
    this.retryAfterSeconds = retryAfterSeconds;
    this.requestId = requestId;
    this.details = details;
    this.cause = cause;
  }
}

export const isApiError = (error: unknown): error is ApiError => error instanceof ApiError;

/** Failures that need a dismissible notice in addition to the local action state. */
export const isExceptionalApiError = (error: unknown): error is ApiError => isApiError(error) && ["server", "network", "timeout", "invalid-response", "unauthorized", "forbidden"].includes(error.kind);
