import type {
  MentionableAccountDto,
  MentionableRoleDto,
  OperationCategoryDto,
  OperationLogDto,
  OperationLogPageDto,
  OperationTypeDto,
} from "./operation-log-dto";

export type OperationType =
  | "general"
  | "facility"
  | "class-note"
  | "guardian-contact"
  | "student-absence"
  | "makeup-request"
  | "instructor-handoff"
  | "class-cancellation"
  | "makeup-class";

export type OperationCategory = "general" | "consultation" | "class" | "facility" | "notice";

const typeMap: Record<OperationTypeDto, { value: OperationType; label: string }> = {
  GENERAL: { value: "general", label: "일반 공유" },
  FACILITY: { value: "facility", label: "시설" },
  CLASS_NOTE: { value: "class-note", label: "수업 메모" },
  GUARDIAN_CONTACT: { value: "guardian-contact", label: "보호자 연락" },
  STUDENT_ABSENCE: { value: "student-absence", label: "학생 불참" },
  MAKEUP_REQUEST: { value: "makeup-request", label: "보강 요청" },
  INSTRUCTOR_HANDOFF: { value: "instructor-handoff", label: "강사 전달" },
  CLASS_CANCELLATION: { value: "class-cancellation", label: "휴강" },
  MAKEUP_CLASS: { value: "makeup-class", label: "보강" },
};

const categoryMap: Record<OperationCategoryDto, { value: OperationCategory; label: string }> = {
  GENERAL: { value: "general", label: "일반 공유" },
  CONSULTATION: { value: "consultation", label: "보호자 연락" },
  CLASS: { value: "class", label: "수업" },
  FACILITY: { value: "facility", label: "시설" },
  NOTICE: { value: "notice", label: "공지" },
};

export function operationCategoryLabel(category: string) {
  return Object.prototype.hasOwnProperty.call(categoryMap, category)
    ? categoryMap[category as OperationCategoryDto].label
    : category;
}

const roleMap: Record<MentionableRoleDto, string> = {
  ADMIN: "관리자",
  STAFF: "직원",
  INSTRUCTOR: "강사",
};

const koreaDateTime = (instant: string) => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(instant));
  const value = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return { date: `${value("year")}-${value("month")}-${value("day")}`, time: `${value("hour")}:${value("minute")}` };
};

export type OperationLog = ReturnType<typeof mapOperationLog>;
export const mapOperationLog = (dto: OperationLogDto) => {
  const occurred = koreaDateTime(dto.occurredAt);
  return {
    id: String(dto.id),
    version: dto.version,
    category: categoryMap[dto.category].value,
    categoryLabel: categoryMap[dto.category].label,
    categoryCode: dto.category,
    type: typeMap[dto.type].value,
    typeCode: dto.type,
    typeLabel: typeMap[dto.type].label,
    content: dto.content,
    author: { id: String(dto.authorAccountId), name: dto.authorName },
    student: dto.relatedStudentId === null ? null : {
      id: String(dto.relatedStudentId),
      name: dto.relatedStudentName ?? "이름 미등록",
    },
    mentions: dto.mentionedAccounts.map((account) => ({
      id: String(account.accountId),
      name: account.displayName,
      confirmedAt: account.confirmedAt,
    })),
    confirmedAt: dto.confirmedAt,
    canConfirm: dto.canConfirm,
    canEdit: dto.canEdit,
    occurredAt: dto.occurredAt,
    createdAt: dto.createdAt,
    date: occurred.date,
    time: occurred.time,
  };
};

export const mapOperationLogPage = (dto: OperationLogPageDto) => ({
  items: dto.items.map(mapOperationLog),
  pagination: {
    page: dto.page,
    size: dto.size,
    totalElements: dto.totalElements,
    totalPages: dto.totalPages,
  },
});

export type MentionableAccount = ReturnType<typeof mapMentionableAccount>;
export const mapMentionableAccount = (dto: MentionableAccountDto) => ({
  id: String(dto.accountId),
  name: dto.displayName,
  role: dto.role.toLowerCase() as Lowercase<MentionableRoleDto>,
  roleLabel: roleMap[dto.role],
});

export const operationTypeOptions = Object.entries(typeMap).map(([code, item]) => ({
  code: code as OperationTypeDto,
  ...item,
}));

export const operationCategoryForType: Record<OperationTypeDto, OperationCategoryDto> = {
  GENERAL: "GENERAL",
  FACILITY: "FACILITY",
  CLASS_NOTE: "CLASS",
  GUARDIAN_CONTACT: "CONSULTATION",
  STUDENT_ABSENCE: "CLASS",
  MAKEUP_REQUEST: "CLASS",
  INSTRUCTOR_HANDOFF: "NOTICE",
  CLASS_CANCELLATION: "CLASS",
  MAKEUP_CLASS: "CLASS",
};

export const operationTypeDto: Record<OperationType, OperationTypeDto> = Object.fromEntries(
  Object.entries(typeMap).map(([code, item]) => [item.value, code]),
) as Record<OperationType, OperationTypeDto>;

export const operationCategoryDto: Record<OperationCategory, OperationCategoryDto> = Object.fromEntries(
  Object.entries(categoryMap).map(([code, item]) => [item.value, code]),
) as Record<OperationCategory, OperationCategoryDto>;
