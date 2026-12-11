import type { AuthenticatedRequester } from "../../schedule/api/schedule-repository";
import { asArray, asBoolean, asEnum, asId, asIsoInstant, asNonNegativeInteger, asNullableId, asNullableIsoInstant, asNullableString, asRecord, asString } from "../../../shared/api/wire-contract";
import { portfolioStatuses, portfolioTools, type PortfolioContent, type PortfolioPage, type PortfolioReview, type PortfolioSave, type PortfolioWork } from "../model";

const id = (value: unknown, name: string) => String(asId(value, name));
const nullableId = (value: unknown, name: string) => { const parsed = asNullableId(value, name); return parsed === null ? null : String(parsed); };
export const numericPortfolioId = (value: string) => asId(Number(value), "id");
export const studentPortfolioPath = (studentId: string) => `/v1/portfolio/students/${numericPortfolioId(studentId)}`;
export const workPath = (work: Pick<PortfolioWork, "studentId" | "id">) => `${studentPortfolioPath(work.studentId)}/works/${numericPortfolioId(work.id)}`;
export function parsePortfolioWork(value: unknown): PortfolioWork {
  const r = asRecord(value);
  return {
    id: id(r.id, "id"), studentId: id(r.studentId, "studentId"), courseId: id(r.courseId, "courseId"),
    studentName: asString(r.studentName, "studentName"), courseName: asString(r.courseName, "courseName"),
    title: asString(r.title, "title"), description: asString(r.description, "description"), tool: asEnum(r.tool, portfolioTools, "tool"),
    sourceUrl: asNullableString(r.sourceUrl, "sourceUrl"), mediaType: asEnum(r.mediaType, ["NONE", "IMAGE", "VIDEO"] as const, "mediaType"),
    mediaUrl: asNullableString(r.mediaUrl, "mediaUrl"), mediaAltText: asNullableString(r.mediaAltText, "mediaAltText"),
    mediaUploadId: r.mediaUploadId === undefined ? null : nullableId(r.mediaUploadId, "mediaUploadId"),
    uploaderAccountId: id(r.uploaderAccountId, "uploaderAccountId"), uploaderName: asString(r.uploaderName, "uploaderName"),
    uploadedOnBehalf: asBoolean(r.uploadedOnBehalf, "uploadedOnBehalf"), reviewerAccountId: nullableId(r.reviewerAccountId, "reviewerAccountId"),
    reviewerName: asNullableString(r.reviewerName, "reviewerName"), status: asEnum(r.status, portfolioStatuses, "status"), featured: asBoolean(r.featured, "featured"),
    reviewNote: asNullableString(r.reviewNote, "reviewNote"), publicComment: asNullableString(r.publicComment, "publicComment"),
    submittedAt: asNullableIsoInstant(r.submittedAt, "submittedAt"), reviewedAt: asNullableIsoInstant(r.reviewedAt, "reviewedAt"), publishedAt: asNullableIsoInstant(r.publishedAt, "publishedAt"),
    createdAt: asIsoInstant(r.createdAt, "createdAt"), updatedAt: asIsoInstant(r.updatedAt, "updatedAt"), version: asNonNegativeInteger(r.version, "version"),
  };
}
export const contentBody = (content: PortfolioContent) => ({ ...content, courseId: numericPortfolioId(content.courseId), mediaUploadId: content.mediaUploadId ? numericPortfolioId(content.mediaUploadId) : null, mediaUrl: content.mediaUploadId ? null : content.mediaUrl });
export async function getPortfolio(requester: AuthenticatedRequester, studentId: string | null, page: number, signal?: AbortSignal, size = 20): Promise<PortfolioPage> {
  const path = studentId ? `${studentPortfolioPath(studentId)}/works` : "/v1/portfolio/review-queue";
  const { data } = await requester.request(`${path}?page=${asNonNegativeInteger(page, "page")}&size=${asNonNegativeInteger(size, "size")}`, { signal });
  const r = asRecord(data);
  return { items: asArray(r.items, "items").map(parsePortfolioWork), total: asNonNegativeInteger(r.total, "total"), page: asNonNegativeInteger(r.page, "page"), size: asNonNegativeInteger(r.size, "size") };
}
export async function savePortfolio(requester: AuthenticatedRequester, input: PortfolioSave) {
  const content = contentBody(input.content);
  const path = input.work ? workPath(input.work) : `${studentPortfolioPath(input.studentId)}/works${input.publish ? "/create-and-publish" : ""}`;
  const body = input.work ? { version: input.work.version, content } : input.publish ? { content, publicComment: null } : content;
  return parsePortfolioWork((await requester.request(path, { method: input.work ? "PUT" : "POST", body })).data);
}
export async function actOnPortfolio(requester: AuthenticatedRequester, work: PortfolioWork, action: "submit" | "withdraw" | "featured") {
  return parsePortfolioWork((await requester.request(`${workPath(work)}/${action}`, { method: action === "featured" ? "PUT" : "POST", body: { version: work.version, ...(action === "featured" ? { featured: !work.featured } : {}) } })).data);
}
export async function reviewPortfolio(requester: AuthenticatedRequester, { work, decision, reviewNote, publicComment }: PortfolioReview) {
  return parsePortfolioWork((await requester.request(`${workPath(work)}/review`, { method: "POST", body: { version: work.version, decision, reviewNote: reviewNote ?? null, publicComment: decision === "APPROVE" ? publicComment ?? null : null } })).data);
}

/** 학생 한 명의 작품 전체. 상태·첨부 필터의 건수를 현재 페이지가 아니라 실제 전체로 보여 주기 위해 최대 크기로 이어 읽는다. */
export const PORTFOLIO_ALL_PAGE_SIZE = 100;
export async function getAllStudentPortfolio(requester: AuthenticatedRequester, studentId: string, signal?: AbortSignal, maxPages = 10): Promise<PortfolioPage> {
  const first = await getPortfolio(requester, studentId, 0, signal, PORTFOLIO_ALL_PAGE_SIZE);
  const items = [...first.items];
  for (let page = 1; page < maxPages && items.length < first.total && first.size > 0; page++) {
    const next = await getPortfolio(requester, studentId, page, signal, PORTFOLIO_ALL_PAGE_SIZE);
    if (next.items.length === 0) break;
    items.push(...next.items);
  }
  return { items, total: first.total, page: 0, size: Math.max(items.length, first.total) };
}
