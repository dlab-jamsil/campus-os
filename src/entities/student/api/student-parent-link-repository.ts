import type { AuthenticatedRequester } from "../../schedule/api/schedule-repository";
import { asArray, asEnum, asId, asIsoInstant, asNonNegativeInteger, asNullableIsoInstant, asRecord } from "../../../shared/api/wire-contract";

export type StudentParentLink = { status: "ACTIVE" | "LOCKED" | "EXPIRED" | "REVOKED"; expiresAt: string; lastVerifiedAt: string | null };

/** The admin list has no student filter; follow its pagination rather than assuming the first page. */
export async function getStudentParentLink(requester: AuthenticatedRequester, studentId: string, signal?: AbortSignal): Promise<StudentParentLink | null> {
  for (let page = 0; ; page += 1) {
    const { data } = await requester.request(`/v1/parent-links?page=${page}&size=100`, { signal });
    const result = asRecord(data);
    const items = asArray(result.items, "items");
    for (const value of items) {
      const student = asRecord(value);
      if (String(asId(student.studentId, "studentId")) !== studentId) continue;
      if (student.link === null) return null;
      const link = asRecord(student.link, "link");
      return { status: asEnum(link.status, ["ACTIVE", "LOCKED", "EXPIRED", "REVOKED"] as const, "status"), expiresAt: asIsoInstant(link.expiresAt, "expiresAt"), lastVerifiedAt: asNullableIsoInstant(link.lastVerifiedAt, "lastVerifiedAt") };
    }
    const size = asNonNegativeInteger(result.size, "size");
    if (!items.length || !size || (page + 1) * size >= asNonNegativeInteger(result.total, "total")) return null;
  }
}
