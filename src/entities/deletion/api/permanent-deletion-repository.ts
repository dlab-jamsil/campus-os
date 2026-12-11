import type { ApiRequestOptions, ApiResponse } from "../../../shared/api/api-client";
import { deletionError } from "./deletion-error";

const paths = {
  course: "academic/courses", certification: "certifications", messageTemplate: "messages/templates",
  assessment: "assessments", consultationLead: "consultation-leads", announcement: "announcements",
  "student": "students", semester: "academic/semesters", academicClass: "academic/classes",
} as const;
export type PermanentDeletionInput = { target: keyof typeof paths; id: string | number } | { target: "externalAccount"; id: string | number; studentId: string | number };
export type DeletionRequester = { request<T>(path: string, options?: ApiRequestOptions): Promise<ApiResponse<T>> };
const idPath = (id: string | number) => {
  if (!/^[1-9]\d*$/.test(String(id))) throw new Error("삭제할 항목을 다시 선택해 주세요.");
  return String(id);
};
export async function permanentlyDelete(requester: DeletionRequester, input: PermanentDeletionInput) {
  const path = input.target === "externalAccount" ? `students/${idPath(input.studentId)}/external-accounts` : paths[input.target];
  try { await requester.request(`/v1/${path}/${idPath(input.id)}/permanent`, { method: "DELETE" }); }
  catch (cause) { throw deletionError(cause); }
}
