import { expect, test } from "@playwright/test";
import { updateCounselingResult, addCounselingContact, addCounselingNote, assignCounselingLead, changeCounselingStatus, createCounselingLead, getCounselingDetail, getCounselingLeads, type CounselingLead } from "../../src/entities/counseling/api/counseling-repository";
import type { AuthenticatedRequester } from "../../src/entities/schedule/api/schedule-repository";
import type { ApiResponse } from "../../src/shared/api/api-client";

const lead: CounselingLead = { createdAt: "2026-08-20T01:00:00Z", codingExperience: "블록 코딩", trialClassAt: "2026-08-29T01:00:00Z", lastTrialGuideContact: null, lastFollowUpContact: null, leadId: 31, studentName: "동명이인", grade: "초5", guardianName: "보호자", guardianRelationship: "MOTHER", maskedPhone: "010-****-1234", interestedCourseId: 71, interestedCourseName: "Python C1", preferredSchedule: "토요일", source: "검색", fit: "HIGH", recommendedCourseId: 71, recommendedCourseName: "Python C1", recommendationNote: "추천", status: "FOLLOW_UP", assigneeAccountId: 2, assigneeName: "Young", nextContactAt: null, convertedStudentId: null, version: 4, updatedAt: "2026-08-25T01:00:00Z" };
const detail = { lead, notes: [], contacts: [] };
const response = <T>(data: unknown): ApiResponse<T> => ({ data: data as T, status: 200, requestId: "counseling", headers: new Headers() });

test("상담 목록과 상세는 leadId, 마스킹 연락처와 version을 보존한다", async () => {
  const requester: AuthenticatedRequester = { async request<T>(path) { return response<T>(path.includes("?page") ? { items: [lead, { ...lead, leadId: 32 }], page: 0, size: 100, totalElements: 2, totalPages: 1, statusCounts: { FOLLOW_UP: 2 } } : detail); } };
  await expect(getCounselingLeads(requester)).resolves.toMatchObject({ items: [{ leadId: 31 }, { leadId: 32 }] });
  await expect(getCounselingDetail(requester, 31)).resolves.toMatchObject({ lead: { maskedPhone: "010-****-1234", version: 4 } });
});

test("메모·연락·상태·담당자 명령은 이름이 아닌 leadId와 version을 사용한다", async () => {
  const calls: Array<{ path: string; body: unknown }> = [];
  const requester: AuthenticatedRequester = { async request<T>(path, options) { calls.push({ path, body: options?.body }); return response<T>(detail); } };
  await addCounselingNote(requester, 31, "체험 안내"); await addCounselingContact(requester, { ...lead, nextContactAt: "2026-08-28T03:00:00Z" },
    { purpose: "FOLLOW_UP", type: "PHONE", occurredAt: "2026-08-25T03:00:00Z" });
  await changeCounselingStatus(requester, lead, "ON_HOLD", null); await assignCounselingLead(requester, lead, 7);
  expect(calls[0]).toEqual({ path: "/v1/consultation-leads/31/notes", body: { content: "체험 안내" } });
  expect(calls[1].body).toMatchObject({ version: 4, type: "PHONE", purpose: "FOLLOW_UP", direction: "OUTBOUND", outcome: "COMPLETED", nextContactAt: "2026-08-28T03:00:00Z" });
  expect(calls[2].body).toEqual({ version: 4, status: "ON_HOLD", nextContactAt: null });
  expect(calls[3].body).toEqual({ version: 4, assigneeAccountId: 7 });
});

test("새 상담은 필수 연락처와 선택한 과정·담당 정보를 API에 전달한다", async () => {
  const calls: Array<{ path: string; method?: string; body: unknown }> = [];
  const requester: AuthenticatedRequester = { async request<T>(path, options) { calls.push({ path, method: options?.method, body: options?.body }); return response<T>(detail); } };
  await createCounselingLead(requester, { studentName: " 신규학생 ", codingExperience: " 블록 코딩 ", trialClassAt: null, grade: " 초5 ", guardianName: " 보호자 ", guardianRelationship: "MOTHER", guardianPhone: " 010-1234-5678 ", interestedCourseId: 71, preferredSchedule: " 토요일 ", source: " 전화 ", fit: "MEDIUM", recommendedCourseId: 71, recommendationNote: " 체험 권장 ", assigneeAccountId: 2, nextContactAt: null });
  expect(calls).toEqual([{ path: "/v1/consultation-leads", method: "POST", body: { studentName: "신규학생", codingExperience: "블록 코딩", trialClassAt: null, grade: "초5", guardianName: "보호자", guardianRelationship: "MOTHER", guardianPhone: "010-1234-5678", interestedCourseId: 71, preferredSchedule: "토요일", source: "전화", fit: "MEDIUM", recommendedCourseId: 71, recommendationNote: "체험 권장", assigneeAccountId: 2, nextContactAt: null } }]);
});

test("깨진 상담 목록과 상세 응답은 fixture로 대체하지 않고 거부한다", async () => {
  const requester: AuthenticatedRequester = { async request<T>(path) { return response<T>(path.includes("?page") ? { items: null } : { lead, notes: null, contacts: [] }); } };
  await expect(getCounselingLeads(requester)).rejects.toThrow("상담 목록");
  await expect(getCounselingDetail(requester, 31)).rejects.toThrow("상담 이력");
});

test("상담 결과 저장은 최초 문의와 기존 배정을 보존하고 전화번호를 변경하지 않는다", async () => {
  const requester: AuthenticatedRequester = { async request<T>(path, options) {
    expect(path).toBe("/v1/consultation-leads/31");
    expect(options?.method).toBe("PUT");
    expect(options?.body).toEqual({
      version: 4, studentName: "동명이인", grade: "초5", guardianName: "보호자", guardianRelationship: "MOTHER", guardianPhone: null,
      interestedCourseId: 71, preferredSchedule: "토요일", source: "검색", assigneeAccountId: 2, nextContactAt: "2026-08-30T01:00:00Z",
      codingExperience: "블록 코딩", trialClassAt: "2026-08-29T01:00:00Z", recommendedCourseId: 72, recommendationNote: "심화", fit: "MEDIUM",
    });
    return response<T>(detail);
  } };
  await updateCounselingResult(requester, { ...lead, nextContactAt: "2026-08-30T01:00:00Z" }, { fit: "MEDIUM", recommendedCourseId: 72, recommendationNote: " 심화 " });
});

test("상담 상태별 목록은 첫 페이지 이후의 학생도 한 번씩 표시한다", async () => {
  const requester: AuthenticatedRequester = { async request<T>(path) {
    const items = path.includes("page=0") ? [lead] : [lead, { ...lead, leadId: 32, status: "CLOSED" }];
    return response<T>({ items, totalPages: 2 });
  } };
  await expect(getCounselingLeads(requester)).resolves.toMatchObject({ items: [{ leadId: 31 }, { leadId: 32 }] });
});
