import type { ApiClient } from "../../../shared/api/api-client";
import { asEnum, asIsoInstant, asNonNegativeInteger, asRecord, asString } from "../../../shared/api/wire-contract";
import type { ParentLink, ParentLinkAudit, ParentLinkIssue, ParentLinkIssued, ParentStudentLink } from "../models";
import { id, list, nullable, parseParentPage } from "./parent-parser";
export function parseParentLink(value: unknown, path = "response"): ParentLink {
  const o = asRecord(value, path);
  return { id: id(o.id, path + ".id"), studentId: id(o.studentId, path + ".studentId"), guardianRelationId: id(o.guardianRelationId, path + ".guardianRelationId"), status: asEnum(o.status, ["ACTIVE", "LOCKED", "EXPIRED", "REVOKED"] as const, path + ".status"), expiresAt: asIsoInstant(o.expiresAt, path + ".expiresAt"), failedAttempts: asNonNegativeInteger(o.failedAttempts, path + ".failedAttempts"), lastVerifiedAt: nullable(o.lastVerifiedAt, path + ".lastVerifiedAt", asIsoInstant), version: asNonNegativeInteger(o.version, path + ".version") };
}
const parseStudentLink = (value: unknown, path: string): ParentStudentLink => { const o = asRecord(value, path); return { studentId: id(o.studentId, path + ".studentId"), studentName: asString(o.studentName, path + ".studentName"), link: nullable(o.link, path + ".link", parseParentLink) }; };
export const getParentLinks = async (client: ApiClient, page: number, signal?: AbortSignal) => parseParentPage((await client.request(`/v1/parent-links?page=${page}&size=20`, { signal, cache: "no-store" })).data, parseStudentLink);
export const issueParentLink = async (client: ApiClient, input: ParentLinkIssue): Promise<ParentLinkIssued> => {
  const relation = Number(id(Number(input.guardianRelationId), "guardianRelationId"));
  const student = id(Number(input.studentId), "studentId");
  const o = asRecord((await client.request(`/v1/parent-links/students/${student}`, { method: "POST", body: { guardianRelationId: relation, expiresAt: asIsoInstant(input.expiresAt, "expiresAt") }, cache: "no-store" })).data);
  const linkToken = asString(o.linkToken, "response.linkToken");
  if (!/^[A-Za-z0-9_-]{43}$/.test(linkToken)) throw new Error("발급 결과를 확인하지 못했어요. 목록을 다시 확인해 주세요.");
  return { link: parseParentLink(o.link, "response.link"), linkToken };
};
export const changeParentLink = async (client: ApiClient, action: "revoke" | "unlock", link: ParentLink) => parseParentLink((await client.request(`/v1/parent-links/${id(Number(link.id), "linkId")}/${action}`, { method: "POST", body: { version: link.version }, cache: "no-store" })).data);
export const getParentLinkHistory = async (client: ApiClient, linkId: string, signal?: AbortSignal): Promise<ParentLinkAudit[]> => list((await client.request(`/v1/parent-links/${id(Number(linkId), "linkId")}/history`, { signal, cache: "no-store" })).data, "response", (v, p) => { const o = asRecord(v, p); return { id: id(o.id, p + ".id"), actorAccountId: nullable(o.actorAccountId, p + ".actorAccountId", id), action: asString(o.action, p + ".action"), occurredAt: asIsoInstant(o.occurredAt, p + ".occurredAt") }; });
