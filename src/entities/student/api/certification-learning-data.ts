import type { CertificationRequester } from "./student-certification-repository";

/** BE #407 `learning-data`: 연결 과정과 권한 범위 안의 PREPARING 학생 수입니다. */
export type CertificationLearningData = {
  certificationId: string;
  version: number;
  courses: { courseId: string; name: string }[];
  preparingStudentCount: number;
  /** CAMPUS는 캠퍼스 전체, ASSIGNED_STUDENTS는 담당 강사의 학생만 센 값입니다. */
  scope: "CAMPUS" | "ASSIGNED_STUDENTS";
};

const invalid = () => new Error("자격증 학습 데이터 형식이 올바르지 않습니다.");

export function parseCertificationLearningData(value: unknown): CertificationLearningData {
  if (!value || typeof value !== "object") throw invalid();
  const item = value as Record<string, unknown>;
  if (typeof item.certificationId !== "number" || typeof item.version !== "number" || typeof item.preparingStudentCount !== "number" || !Array.isArray(item.courses) || (item.scope !== "CAMPUS" && item.scope !== "ASSIGNED_STUDENTS")) throw invalid();
  const courses = item.courses.map((course) => {
    if (!course || typeof course !== "object") throw invalid();
    const { courseId, name } = course as Record<string, unknown>;
    if (typeof courseId !== "number" || typeof name !== "string") throw invalid();
    return { courseId: String(courseId), name };
  });
  return { certificationId: String(item.certificationId), version: item.version, courses, preparingStudentCount: item.preparingStudentCount, scope: item.scope };
}

export const getCertificationLearningData = async (requester: CertificationRequester, certificationId: string, signal?: AbortSignal) =>
  parseCertificationLearningData((await requester.request(`/v1/certifications/${encodeURIComponent(certificationId)}/learning-data`, { signal })).data);

export type ReplaceCertificationCourses = { certificationId: string; courseIds: string[]; version: number };
export const replaceCertificationCourses = async (requester: CertificationRequester, input: ReplaceCertificationCourses) =>
  parseCertificationLearningData((await requester.request(`/v1/certifications/${encodeURIComponent(input.certificationId)}/courses`, {
    method: "PUT", body: { courseIds: input.courseIds.map(Number), version: input.version },
  })).data);
