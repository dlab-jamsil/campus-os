import { isApiError } from "../../../shared/api/api-error";
import { asArray, asId, asIsoInstant, asNonNegativeInteger, asRecord, asString, parsePageFields } from "../../../shared/api/wire-contract";
import { parseOperationLogDto } from "./operation-log-dto";
import { mapOperationLog, type OperationLog } from "./operation-log-mapper";
import type { OperationRequester } from "./operation-log-repository";

export type OperationEditInput = { id: string; content: string; expectedVersion: number };
export type OperationHistoryEntry = { id: number; beforeContent: string; afterContent: string; beforeVersion: number; afterVersion: number; editorAccountId: number; editorName: string; editedAt: string };
export type OperationHistoryPage = { items: OperationHistoryEntry[]; page: number; size: number; totalElements: number; totalPages: number };
export class OperationConflictError extends Error {
  constructor(readonly current: OperationLog, readonly confirmed: boolean) {
    super(confirmed ? "이미 확인된 기록은 수정할 수 없습니다. 작성 내용은 유지했습니다." : "기록이 변경되었습니다. 작성 내용은 유지했습니다. 최신 본문과 비교해 주세요.");
  }
}
export async function editOperationLog(requester: OperationRequester, input: OperationEditInput) {
  try {
    const response = await requester.request(`/v1/operation-logs/${encodeURIComponent(input.id)}`, { method: "PATCH", body: { content: input.content, expectedVersion: input.expectedVersion } });
    return mapOperationLog(parseOperationLogDto(response.data));
  } catch (cause) {
    if (isApiError(cause) && cause.status === 409) {
      const detail = asRecord(cause.details);
      if (detail.code === "OPERATION_LOG_VERSION_CONFLICT" || detail.code === "OPERATION_LOG_CONFIRMED") {
        throw new OperationConflictError(mapOperationLog(parseOperationLogDto(detail.current)), detail.code === "OPERATION_LOG_CONFIRMED");
      }
    }
    throw cause;
  }
}
export async function getOperationHistory(requester: OperationRequester, id: string, page: number): Promise<OperationHistoryPage> {
  const response = await requester.request(`/v1/operation-logs/${encodeURIComponent(id)}/history?page=${page}&size=20`);
  const record = asRecord(response.data);
  return { ...parsePageFields(record, "response"), items: asArray(record.items, "response.items").map((value, index) => {
    const path = `response.items[${index}]`; const item = asRecord(value, path);
    return { id: asId(item.id, `${path}.id`), beforeContent: asString(item.beforeContent, `${path}.beforeContent`), afterContent: asString(item.afterContent, `${path}.afterContent`), beforeVersion: asNonNegativeInteger(item.beforeVersion, `${path}.beforeVersion`), afterVersion: asNonNegativeInteger(item.afterVersion, `${path}.afterVersion`), editorAccountId: asId(item.editorAccountId, `${path}.editorAccountId`), editorName: asString(item.editorName, `${path}.editorName`), editedAt: asIsoInstant(item.editedAt, `${path}.editedAt`) };
  }) };
}
