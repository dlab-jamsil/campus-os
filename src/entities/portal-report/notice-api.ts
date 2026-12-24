import { asArray, asBoolean, asEnum, asId, asNonNegativeInteger, asNullableId, asNullableIsoInstant, asNullableString, asRecord, asString } from "../../shared/api/wire-contract";
import type { AuthenticatedRequester } from "../schedule/api/schedule-repository";
import type { ReportNoticeBatchInput, ReportNoticeBatchItem, ReportNoticeBatchResult, ReportNoticePhase, ReportNoticeRow } from "./notice-models";

const statuses = ["NOT_STARTED", "DRAFT", "SUBMITTED", "CHANGES_REQUESTED", "REVIEWED", "PUBLISHED"] as const;
const noticeStatuses = ["PENDING", "SENDING", "SENT", "FAILED", "UNKNOWN", "CANCELED"] as const;
const results = ["QUEUED", "ALREADY_NOTIFIED", "NOT_PUBLISHED", "FAILED"] as const;
const pageSize = 100;
const maxPages = 20;

export function parseReportNoticeRow(value: unknown, p = "items[]"): ReportNoticeRow {
  const o = asRecord(value, p);
  const reportId = o.reportId === undefined ? null : asNullableId(o.reportId, `${p}.reportId`);
  return {
    enrollmentId: String(asId(o.enrollmentId, `${p}.enrollmentId`)), studentId: String(asId(o.studentId, `${p}.studentId`)), studentName: asString(o.studentName, `${p}.studentName`),
    classId: String(asId(o.classId, `${p}.classId`)), className: asString(o.className, `${p}.className`), courseName: asString(o.courseName, `${p}.courseName`),
    reportId: reportId === null ? null : String(reportId), status: asEnum(o.status, statuses, `${p}.status`), published: asBoolean(o.published, `${p}.published`),
    notified: asBoolean(o.notified, `${p}.notified`),
    noticeStatus: o.linkMessageStatus === null || o.linkMessageStatus === undefined ? null : asEnum(o.linkMessageStatus, noticeStatuses, `${p}.linkMessageStatus`),
    noticedAt: o.linkMessagedAt === undefined ? null : asNullableIsoInstant(o.linkMessagedAt, `${p}.linkMessagedAt`),
  };
}

/** 작성 현황(GET /v1/portal-reports)을 끝까지 읽어 수강마다 한 줄로 돌려준다. 정렬은 서버(반 이름, 학생 이름)를 따른다. */
export async function getReportNoticeRows(r: AuthenticatedRequester, semesterId: string, phase: ReportNoticePhase, signal?: AbortSignal) {
  const rows: ReportNoticeRow[] = [];
  for (let page = 0; page < maxPages; page++) {
    const query = new URLSearchParams({ semesterId: String(asId(Number(semesterId), "semesterId")), phase, page: String(page), size: String(pageSize) });
    const o = asRecord((await r.request(`/v1/portal-reports?${query}`, { signal })).data);
    const items = asArray(o.items, "items");
    rows.push(...items.map(item => parseReportNoticeRow(item)));
    if (items.length < pageSize || rows.length >= asNonNegativeInteger(o.total, "total")) break;
  }
  return rows;
}

function parseBatchItem(value: unknown): ReportNoticeBatchItem {
  const o = asRecord(value, "items[]");
  return { enrollmentId: String(asId(o.enrollmentId, "items[].enrollmentId")), studentName: asString(o.studentName, "items[].studentName"), result: asEnum(o.result, results, "items[].result"),
    errorCode: o.errorCode === undefined ? null : asNullableString(o.errorCode, "items[].errorCode"), errorMessage: o.errorMessage === undefined ? null : asNullableString(o.errorMessage, "items[].errorMessage") };
}

export function parseReportNoticeBatchResult(value: unknown): ReportNoticeBatchResult {
  const o = asRecord(value);
  return { queued: asNonNegativeInteger(o.queued, "queued"), alreadyNotified: asNonNegativeInteger(o.alreadyNotified, "alreadyNotified"), notPublished: asNonNegativeInteger(o.notPublished, "notPublished"),
    failed: asNonNegativeInteger(o.failed, "failed"), items: asArray(o.items, "items").map(parseBatchItem) };
}

/** 반 단위 리포트 준비 안내(#542). 대상별 결과를 항상 200으로 돌려주며 같은 요청 키 재시도는 중복 안내를 만들지 않는다. */
export async function sendReportNoticeBatch(r: AuthenticatedRequester, input: ReportNoticeBatchInput) {
  const body = { semesterId: asId(Number(input.semesterId), "semesterId"), phase: input.phase, classId: asId(Number(input.classId), "classId"), idempotencyKey: input.idempotencyKey, linkExpiresAt: input.linkExpiresAt, templateId: null, channelPolicy: null };
  return parseReportNoticeBatchResult((await r.request("/v1/portal-reports/link-messages/batch", { method: "POST", body })).data);
}
