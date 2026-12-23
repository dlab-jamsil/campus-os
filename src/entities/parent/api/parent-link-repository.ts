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
  const response = await client.request(`/v1/parent-links/students/${student}/send`, {
    method: "POST", body: { guardianRelationId: relation, expiresAt: asIsoInstant(input.expiresAt, "expiresAt"), idempotencyKey: input.idempotencyKey }, cache: "no-store",
  });
  if (response.status !== 202) throw new Error("발송 접수를 확인하지 못했습니다.");
  const o = asRecord(response.data);
  return { linkId: id(o.linkId, "response.linkId"), deliveryId: id(o.deliveryId, "response.deliveryId"),
    status: asEnum(o.status, ["PENDING", "SENT", "FAILED", "UNKNOWN", "CANCELLED"] as const, "response.status") };
};
export const changeParentLink = async (client: ApiClient, action: "revoke" | "unlock", link: ParentLink) => parseParentLink((await client.request(`/v1/parent-links/${id(Number(link.id), "linkId")}/${action}`, { method: "POST", body: { version: link.version }, cache: "no-store" })).data);
export const getParentLinkHistory = async (client: ApiClient, linkId: string, signal?: AbortSignal): Promise<ParentLinkAudit[]> => list((await client.request(`/v1/parent-links/${id(Number(linkId), "linkId")}/history`, { signal, cache: "no-store" })).data, "response", (v, p) => { const o = asRecord(v, p); return { id: id(o.id, p + ".id"), actorAccountId: nullable(o.actorAccountId, p + ".actorAccountId", id), action: asString(o.action, p + ".action"), occurredAt: asIsoInstant(o.occurredAt, p + ".occurredAt") }; });
