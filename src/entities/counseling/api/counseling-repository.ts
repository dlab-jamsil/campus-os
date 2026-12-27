import type { AuthenticatedRequester } from "../../schedule/api/schedule-repository";

export type LeadStatus = "NEW" | "TRIAL_SCHEDULED" | "FOLLOW_UP" | "CONVERTED" | "ON_HOLD" | "CLOSED";
type LastContact = { type: "PHONE" | "SMS"; occurredAt: string };
export type CounselingLead = {
  createdAt: string; codingExperience: string | null; trialClassAt: string | null;
  lastTrialGuideContact: LastContact | null; lastFollowUpContact: LastContact | null;
  leadId: number; studentName: string; grade: string | null; guardianName: string | null; guardianRelationship: string | null;
  maskedPhone: string | null; interestedCourseId: number | null; interestedCourseName: string | null; preferredSchedule: string | null;
  source: string | null; fit: "HIGH" | "MEDIUM" | "LOW" | null; recommendedCourseId: number | null;
  recommendedCourseName: string | null; recommendationNote: string | null; status: LeadStatus;
  assigneeAccountId: number | null; assigneeName: string | null; nextContactAt: string | null;
  convertedStudentId: number | null; version: number; updatedAt: string;
};
export type CounselingNote = { noteId: number; authorAccountId: number; authorName: string; content: string; recordedAt: string };
export type CounselingContact = { purpose: "TRIAL_GUIDE" | "FOLLOW_UP" | null; contactId: number; authorAccountId: number; authorName: string; type: string; direction: string; outcome: string; content: string | null; occurredAt: string };
export type CounselingDetail = { lead: CounselingLead; notes: CounselingNote[]; contacts: CounselingContact[] };
export type CounselingPage = { items: CounselingLead[]; page: number; size: number; totalElements: number; totalPages: number; statusCounts: Partial<Record<LeadStatus, number>> };
export type CounselingAssignee = { accountId: number; displayName: string; role: string };
export type CounselingResult = Pick<CounselingLead, "fit" | "recommendedCourseId" | "recommendationNote">;
export type CreateCounselingLeadInput = {
  codingExperience: string | null; trialClassAt: string | null;
  studentName: string; grade: string | null; guardianName: string | null; guardianRelationship: string | null;
  guardianPhone: string; interestedCourseId: number | null; preferredSchedule: string | null; source: string | null;
  fit: CounselingLead["fit"]; recommendedCourseId: number | null; recommendationNote: string | null;
  assigneeAccountId: number | null; nextContactAt: string | null;
};

const asObject = (value: unknown, label: string) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${label} 응답 형식이 올바르지 않습니다.`);
  return value as Record<string, unknown>;
};
const parseLead = (value: unknown): CounselingLead => {
  const dto = asObject(value, "상담 lead");
  if (typeof dto.leadId !== "number" || typeof dto.studentName !== "string" || typeof dto.status !== "string" || typeof dto.version !== "number") throw new Error("상담 lead 응답 형식이 올바르지 않습니다.");
  return dto as CounselingLead;
};
const parseDetail = (value: unknown): CounselingDetail => {
  const dto = asObject(value, "상담 상세");
  if (!Array.isArray(dto.notes) || !Array.isArray(dto.contacts)) throw new Error("상담 이력 응답 형식이 올바르지 않습니다.");
  return { lead: parseLead(dto.lead), notes: dto.notes as CounselingNote[], contacts: dto.contacts as CounselingContact[] };
};

export const activeCounseling = (status: LeadStatus) =>
  status === "NEW" || status === "TRIAL_SCHEDULED" || status === "FOLLOW_UP";

async function getPage(requester: AuthenticatedRequester, page: number, signal?: AbortSignal) {
  const response = await requester.request(`/v1/consultation-leads?page=${page}&size=100`, { signal });
  const dto = asObject(response.data, "상담 목록");
  if (!Array.isArray(dto.items)) throw new Error("상담 목록 응답 형식이 올바르지 않습니다.");
  return { ...dto, items: dto.items.map(parseLead) } as CounselingPage;
}
export async function getCounselingLeads(requester: AuthenticatedRequester, signal?: AbortSignal) {
  const first = await getPage(requester, 0, signal);
  if (first.totalPages <= 1) return first;
  // 검색과 상태별 건수가 같은 집합을 보도록 모든 페이지를 읽고, 조회 중 순서가 바뀐 항목은 한 번만 표시한다.
  const items = new Map(first.items.map(lead => [lead.leadId, lead]));
  for (let page = 1; page < first.totalPages; page++) {
    const next = await getPage(requester, page, signal);
    for (const lead of next.items) items.set(lead.leadId, lead);
  }
  return { ...first, items: [...items.values()] };
}

export async function getCounselingDetail(requester: AuthenticatedRequester, leadId: number, signal?: AbortSignal) {
  const response = await requester.request(`/v1/consultation-leads/${leadId}`, { signal }); return parseDetail(response.data);
}
export async function getCounselingAssignees(requester: AuthenticatedRequester, signal?: AbortSignal) {
  const response = await requester.request("/v1/consultation-leads/assignees", { signal });
  if (!Array.isArray(response.data)) throw new Error("상담 담당자 응답 형식이 올바르지 않습니다."); return response.data as CounselingAssignee[];
}
export async function createCounselingLead(requester: AuthenticatedRequester, input: CreateCounselingLeadInput) {
  const response = await requester.request("/v1/consultation-leads", { method: "POST", body: {
    ...input,
    studentName: input.studentName.trim(),
    codingExperience: input.codingExperience?.trim() || null,
    grade: input.grade?.trim() || null,
    guardianName: input.guardianName?.trim() || null,
    guardianPhone: input.guardianPhone.trim(),
    preferredSchedule: input.preferredSchedule?.trim() || null,
    source: input.source?.trim() || null,
    recommendationNote: input.recommendationNote?.trim() || null,
  } });
  return parseDetail(response.data);
}
export async function updateCounselingResult(requester: AuthenticatedRequester, lead: CounselingLead, result: CounselingResult) {
  // 전체 교체이므로 최초 문의와 기존 배정은 유지하고 전화번호는 변경하지 않는다.
  const response = await requester.request(`/v1/consultation-leads/${lead.leadId}`, { method: "PUT", body: {
    version: lead.version, studentName: lead.studentName, grade: lead.grade,
    guardianName: lead.guardianName, guardianRelationship: lead.guardianRelationship, guardianPhone: null,
    interestedCourseId: lead.interestedCourseId, preferredSchedule: lead.preferredSchedule, source: lead.source,
    codingExperience: lead.codingExperience, trialClassAt: lead.trialClassAt,
    assigneeAccountId: lead.assigneeAccountId, nextContactAt: lead.nextContactAt,
    fit: result.fit, recommendedCourseId: result.recommendedCourseId, recommendationNote: result.recommendationNote?.trim() || null,
  } });
  return parseDetail(response.data);
}
export async function addCounselingNote(requester: AuthenticatedRequester, leadId: number, content: string) {
  const response = await requester.request(`/v1/consultation-leads/${leadId}/notes`, { method: "POST", body: { content } }); return parseDetail(response.data);
}
export type CounselingContactInput = LastContact & { purpose: NonNullable<CounselingContact["purpose"]> };

export async function addCounselingContact(requester: AuthenticatedRequester, lead: CounselingLead, input: CounselingContactInput) {
  const response = await requester.request(`/v1/consultation-leads/${lead.leadId}/contacts`, {
    method: "POST",
    body: { ...input, version: lead.version, direction: "OUTBOUND", outcome: "COMPLETED", nextContactAt: lead.nextContactAt },
  });
  return parseDetail(response.data);
}

export async function changeCounselingStatus(requester: AuthenticatedRequester, lead: CounselingLead, status: LeadStatus, nextContactAt: string | null) {
  const response = await requester.request(`/v1/consultation-leads/${lead.leadId}/status`, { method: "PATCH", body: { version: lead.version, status, nextContactAt } }); return parseDetail(response.data);
}
export async function assignCounselingLead(requester: AuthenticatedRequester, lead: CounselingLead, assigneeAccountId: number | null) {
  const response = await requester.request(`/v1/consultation-leads/${lead.leadId}/assignment`, { method: "PATCH", body: { version: lead.version, assigneeAccountId } }); return parseDetail(response.data);
}
export async function convertCounselingLead(requester: AuthenticatedRequester, lead: CounselingLead, classId: number) {
  const response = await requester.request(`/v1/consultation-leads/${lead.leadId}/conversion`, { method: "POST", body: { version: lead.version, classId } });
  const dto = asObject(response.data, "학생 전환");
  if (typeof dto.studentId !== "number" || typeof dto.version !== "number") throw new Error("학생 전환 응답 형식이 올바르지 않습니다.");
  return dto as { leadId: number; studentId: number; alreadyConverted: boolean; version: number; enrollmentId: number | null };
}

export async function revealCounselingPhone(requester: AuthenticatedRequester, leadId: number) {
  const response = await requester.request(`/v1/consultation-leads/${leadId}/contact-reveal`, { method: "POST" });
  const contact = asObject(response.data, "보호자 연락처");
  if (contact.leadId !== leadId || typeof contact.phone !== "string" || !/^\+?\d{7,15}$/.test(contact.phone)) {
    throw new Error("보호자 번호를 확인할 수 없습니다.");
  }
  return contact.phone;
}
