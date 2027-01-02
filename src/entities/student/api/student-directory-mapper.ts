import { guardianDisplayName, guardianRelationshipDisplay } from "../../guardian/guardian-display";
import type { FeedbackStatusDto, GuardianRelationshipDto, StudentDetailDto, StudentDirectoryItemDto, StudentOperationDto, StudentStatusDto } from "./student-directory-dto";

export type StudentStatus = "temporary" | "active" | "waiting" | "paused" | "withdrawn";
export type GuardianRelationship = "mother" | "father" | "grandmother" | "grandfather" | "sibling" | "other";

const statusMap: Record<StudentStatusDto, { value: StudentStatus; label: string }> = {
  TEMPORARY: { value: "temporary", label: "임시 원생" },
  ACTIVE: { value: "active", label: "재원" },
  WAITING: { value: "waiting", label: "대기" },
  PAUSED: { value: "paused", label: "휴원" },
  WITHDRAWN: { value: "withdrawn", label: "퇴원" },
};
const feedbackMap: Record<FeedbackStatusDto, string> = { REQUIRED: "작성 필요", DRAFT: "작성 중", SENT: "전송 완료" };
const relationshipMap: Record<GuardianRelationshipDto, { value: GuardianRelationship; label: string }> = {
  MOTHER: { value: "mother", label: "모" },
  FATHER: { value: "father", label: "부" },
  GRANDMOTHER: { value: "grandmother", label: "조모" },
  GRANDFATHER: { value: "grandfather", label: "조부" },
  SIBLING: { value: "sibling", label: "형제자매" },
  OTHER: { value: "other", label: "기타" },
};

const mapEnrollment = (item: StudentDirectoryItemDto["activeEnrollments"][number]) => ({
  classTimes: item.classTimes, id: String(item.enrollmentId), status: item.enrollmentStatus.toLowerCase(), classId: String(item.classId), className: item.className,
  courseId: String(item.courseId), courseName: item.courseName,
  instructor: item.instructorId === null ? null : { id: String(item.instructorId), name: item.instructorName ?? "이름 미등록" },
});
const mapProgress = (item: StudentDirectoryItemDto["progressSummaries"][number]) => ({
  id: String(item.progressId), courseId: String(item.courseId), stage: item.stageId === null ? null : { id: String(item.stageId), name: item.stageName ?? "이름 미등록" },
});

export type StudentDirectoryItem = ReturnType<typeof mapStudentDirectoryItem>;
export const mapStudentDirectoryItem = (dto: StudentDirectoryItemDto) => ({
  id: String(dto.studentId), name: dto.name, grade: dto.grade ?? "학년 미등록",
  status: statusMap[dto.status].value, statusLabel: statusMap[dto.status].label,
  paymentPhone: dto.paymentPhone, scratchId: dto.scratchId, githubUrl: dto.githubUrl, phone: dto.phone, email: dto.email, schoolName: dto.schoolName, memo: dto.memo,
  primaryGuardian: dto.primaryGuardianId === null || dto.primaryGuardianRelationId === null ? null : {
    relationId: String(dto.primaryGuardianRelationId), guardianId: String(dto.primaryGuardianId),
    name: dto.primaryGuardianName?.trim() || null, displayName: guardianDisplayName({ name: dto.primaryGuardianName, relationship: dto.primaryGuardianRelationship }),
    relationshipLabel: guardianRelationshipDisplay(dto.primaryGuardianRelationship),
    phone: dto.primaryGuardianPhone ?? "연락처 미등록",
  },
  enrollments: dto.activeEnrollments.map(mapEnrollment), progresses: dto.progressSummaries.map(mapProgress),
  feedbackStatus: dto.feedbackStatus.toLowerCase(), feedbackStatusLabel: feedbackMap[dto.feedbackStatus], latestMemo: dto.latestMemo,
});

export type StudentDetail = ReturnType<typeof mapStudentDetail>;
export const mapStudentDetail = (dto: StudentDetailDto) => ({
  id: String(dto.studentId), name: dto.name, birthDate: dto.birthDate, schoolName: dto.schoolName, grade: dto.grade,
  paymentPhone: dto.paymentPhone, phone: dto.phone, email: dto.email, address: dto.address, memo: dto.memo,
  status: statusMap[dto.status].value, statusLabel: statusMap[dto.status].label,
  guardians: dto.guardians.map((guardian) => ({
    relationId: String(guardian.relationId), guardianId: String(guardian.guardianId), name: guardian.name?.trim() || null,
    displayName: guardianDisplayName({ name: guardian.name, relationship: guardian.relationship }),
    phone: guardian.phone, contactMemo: guardian.contactMemo,
    relationship: relationshipMap[guardian.relationship].value, relationshipLabel: relationshipMap[guardian.relationship].label,
    primary: guardian.primary, smsConsentStatus: guardian.smsConsentStatus,
  })),
  enrollments: dto.activeEnrollments.map(mapEnrollment), progresses: dto.progressSummaries.map(mapProgress), tabCounts: dto.tabCounts,
});

export type StudentOperation = ReturnType<typeof mapStudentOperation>;
export const mapStudentOperation = (dto: StudentOperationDto) => ({
  id: String(dto.operationLogId),
  createdAt: dto.createdAt,
  category: dto.category,
  author: dto.authorAccountId === null ? null : { id: String(dto.authorAccountId), name: dto.authorName ?? "이름 미등록" },
  body: dto.body,
});
