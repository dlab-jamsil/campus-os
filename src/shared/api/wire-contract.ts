export type ApiErrorDto = {
  timestamp: string;
  status: number;
  code: string;
  message: string;
  fieldErrors: Record<string, string>;
};

export type PageDto<T> = {
  items: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};

export type IsoDate = string & { readonly __isoDate: unique symbol };
export type IsoTime = string & { readonly __isoTime: unique symbol };
export type IsoInstant = string & { readonly __isoInstant: unique symbol };

export class WireContractError extends Error {
  readonly path: string;
  readonly expected: string;

  constructor(path: string, expected: string) {
    super("처리 결과를 확인하지 못했어요. 잠시 후 다시 확인해 주세요.");
    this.name = "WireContractError";
    this.path = path;
    this.expected = expected;
  }
}

export const asRecord = (value: unknown, path = "response"): Record<string, unknown> => {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new WireContractError(path, "object");
  }
  return value as Record<string, unknown>;
};

export const asArray = (value: unknown, path: string): unknown[] => {
  if (!Array.isArray(value)) throw new WireContractError(path, "array");
  return value;
};

export const asString = (value: unknown, path: string): string => {
  if (typeof value !== "string") throw new WireContractError(path, "string");
  return value;
};

export const asNullableString = (value: unknown, path: string): string | null => {
  if (value === null) return null;
  return asString(value, path);
};

export const asBoolean = (value: unknown, path: string): boolean => {
  if (typeof value !== "boolean") throw new WireContractError(path, "boolean");
  return value;
};

export const asInteger = (value: unknown, path: string): number => {
  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    throw new WireContractError(path, "safe integer");
  }
  return value;
};

export const asNonNegativeInteger = (value: unknown, path: string): number => {
  const parsed = asInteger(value, path);
  if (parsed < 0) throw new WireContractError(path, "non-negative integer");
  return parsed;
};

export const asId = (value: unknown, path: string): number => {
  const parsed = asInteger(value, path);
  if (parsed <= 0) throw new WireContractError(path, "positive integer ID");
  return parsed;
};

export const asNullableId = (value: unknown, path: string): number | null => {
  if (value === null) return null;
  return asId(value, path);
};

export const asEnum = <T extends string>(
  value: unknown,
  values: readonly T[],
  path: string,
): T => {
  if (typeof value !== "string" || !values.includes(value as T)) {
    throw new WireContractError(path, values.join(" | "));
  }
  return value as T;
};

/** Display-only enum: an unlisted server value becomes `fallback` instead of rejecting the whole response. */
export const asEnumOr = <T extends string, F>(
  value: unknown,
  values: readonly T[],
  fallback: F,
): T | F => typeof value === "string" && values.includes(value as T) ? value as T : fallback;

export const asIsoDate =(value: unknown, path: string): IsoDate => {
  const parsed = asString(value, path);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(parsed);
  if (!match) throw new WireContractError(path, "ISO date (YYYY-MM-DD)");
  // Date.UTC remaps years 00–99 to 1900–1999; ISO years must stay literal.
  const date = new Date(0);
  date.setUTCFullYear(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (date.toISOString().slice(0, 10) !== parsed) {
    throw new WireContractError(path, "valid ISO date (YYYY-MM-DD)");
  }
  return parsed as IsoDate;
};

export const asIsoTime = (value: unknown, path: string): IsoTime => {
  const parsed = asString(value, path);
  const match = /^(\d{2}):(\d{2}):(\d{2})(?:\.\d{1,9})?$/.exec(parsed);
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59 || Number(match[3]) > 59) {
    throw new WireContractError(path, "ISO local time (HH:mm:ss)");
  }
  return parsed as IsoTime;
};

export const asIsoInstant = (value: unknown, path: string): IsoInstant => {
  const parsed = asString(value, path);
  if (!/^\d{4}-\d{2}-\d{2}T.+(?:Z|[+-]\d{2}:\d{2})$/.test(parsed) || Number.isNaN(Date.parse(parsed))) {
    throw new WireContractError(path, "ISO-8601 instant with timezone");
  }
  return parsed as IsoInstant;
};

export const asNullableIsoInstant = (value: unknown, path: string): IsoInstant | null => {
  if (value === null) return null;
  return asIsoInstant(value, path);
};

export const parsePageFields = (record: Record<string, unknown>, path: string) => ({
  page: asNonNegativeInteger(record.page, `${path}.page`),
  size: asNonNegativeInteger(record.size, `${path}.size`),
  totalElements: asNonNegativeInteger(record.totalElements, `${path}.totalElements`),
  totalPages: asNonNegativeInteger(record.totalPages, `${path}.totalPages`),
});

export const parseApiErrorDto = (value: unknown): ApiErrorDto => {
  const record = asRecord(value);
  const fieldErrorsRecord = asRecord(record.fieldErrors, "response.fieldErrors");
  const fieldErrors = Object.fromEntries(
    Object.entries(fieldErrorsRecord).map(([key, fieldValue]) => [
      key,
      asString(fieldValue, `response.fieldErrors.${key}`),
    ]),
  );

  const timestamp = asString(record.timestamp, "response.timestamp");
  if (Number.isNaN(Date.parse(timestamp))) {
    throw new WireContractError("response.timestamp", "ISO-8601 timestamp");
  }

  return {
    timestamp,
    status: asNonNegativeInteger(record.status, "response.status"),
    code: asString(record.code, "response.code"),
    message: asString(record.message, "response.message"),
    fieldErrors,
  };
};
