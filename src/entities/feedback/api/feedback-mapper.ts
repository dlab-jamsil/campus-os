import type {
  FeedbackDeliveryStatusDto,
  FeedbackDeliveryHistoryDto,
  FeedbackDto,
  FeedbackPageDto,
  FeedbackPhaseDto,
  FeedbackSendDto,
  FeedbackSemesterDto,
  FeedbackSemesterPageDto,
  FeedbackStatusDto,
  FeedbackTargetDto,
  FeedbackTargetPageDto,
  FeedbackTargetStatusDto,
  FeedbackContactDto,
  FeedbackContactChannelDto,
} from "./feedback-dto";

export type FeedbackPhase = "beginning" | "middle" | "ending";
export type FeedbackStatus = "draft" | "sent";
export type FeedbackDeliveryStatus = "pending" | "sent" | "failed" | "unknown";
export type FeedbackContactChannel = "phone" | "kakao" | "inPerson" | "other";

const phases: Record<FeedbackPhaseDto, { value: FeedbackPhase; label: string }> = {
  BEGINNING: { value: "beginning", label: "학기 초" },
  MIDDLE: { value: "middle", label: "학기 중" },
  ENDING: { value: "ending", label: "학기 마무리" },
};

const statuses: Record<FeedbackStatusDto, { value: FeedbackStatus; label: string }> = {
  DRAFT: { value: "draft", label: "작성 중" },
  SENT: { value: "sent", label: "전송 완료" },
};

const deliveries: Record<
  FeedbackDeliveryStatusDto,
  { value: FeedbackDeliveryStatus; label: string }
> = {
  PENDING: { value: "pending", label: "전송 중" },
  SENT: { value: "sent", label: "전송 완료" },
  FAILED: { value: "failed", label: "전송 실패" },
  UNKNOWN: { value: "unknown", label: "전송 확인 필요" },
};

const targetStatuses: Record<
  FeedbackTargetStatusDto,
  { value: "required" | "skipped" | FeedbackStatus; label: string }
> = {
  REQUIRED: { value: "required", label: "작성 필요" },
  SKIPPED: { value: "skipped", label: "대상 제외" },
  DRAFT: statuses.DRAFT,
  SENT: { value: "sent", label: "연락 완료" },
};

const contactChannels: Record<FeedbackContactChannelDto, { value: FeedbackContactChannel; label: string }> = {
  PHONE: { value: "phone", label: "전화" },
  KAKAO: { value: "kakao", label: "카카오톡" },
  IN_PERSON: { value: "inPerson", label: "대면" },
  OTHER: { value: "other", label: "기타" },
};

export const feedbackContactChannelDto: Record<FeedbackContactChannel, FeedbackContactChannelDto> = {
  phone: "PHONE",
  kakao: "KAKAO",
  inPerson: "IN_PERSON",
  other: "OTHER",
};

export type FeedbackContact = ReturnType<typeof mapFeedbackContact>;
export const mapFeedbackContact = (dto: FeedbackContactDto) => ({
  id: String(dto.id),
  enrollmentId: String(dto.enrollmentId),
  semesterId: String(dto.semesterId),
  phase: phases[dto.phase].value,
  phaseLabel: phases[dto.phase].label,
  channel: contactChannels[dto.channel].value,
  channelLabel: contactChannels[dto.channel].label,
  guardianRelationId: dto.guardianRelationId === null ? null : String(dto.guardianRelationId),
  guardianName: dto.guardianNameSnapshot,
  actor: { id: String(dto.actorAccountId), name: dto.actorNameSnapshot },
  contactedAt: dto.contactedAt,
  note: dto.note,
  createdAt: dto.createdAt,
});

export const feedbackPhaseDto: Record<FeedbackPhase, FeedbackPhaseDto> = {
  beginning: "BEGINNING",
  middle: "MIDDLE",
  ending: "ENDING",
};

export type TermFeedback = ReturnType<typeof mapFeedback>;

export const mapFeedback = (dto: FeedbackDto) => ({
  id: String(dto.feedbackId),
  enrollmentId: String(dto.enrollmentId),
  semester: { id: String(dto.semesterId), name: dto.semesterName },
  phase: phases[dto.phase].value,
  phaseLabel: phases[dto.phase].label,
  course: {
    id: String(dto.courseId),
    code: dto.courseCode,
    name: dto.courseName,
  },
  author: { id: String(dto.authorAccountId), name: dto.authorName },
  status: statuses[dto.status].value,
  statusLabel: statuses[dto.status].label,
  body: dto.body,
  authoredAt: dto.authoredAt,
  sentAt: dto.sentAt,
  version: dto.version,
});

export const mapFeedbackPage = (dto: FeedbackPageDto) => ({
  items: dto.items.map(mapFeedback),
  pagination: {
    page: dto.page,
    size: dto.size,
    totalElements: dto.totalElements,
    totalPages: dto.totalPages,
  },
});

export const mapFeedbackSend = (dto: FeedbackSendDto) => ({
  feedback: mapFeedback(dto.feedback),
  delivery: {
    id: String(dto.deliveryId),
    status: deliveries[dto.deliveryStatus].value,
    statusLabel: deliveries[dto.deliveryStatus].label,
    failureCode: dto.failureCode,
    failureReason: dto.failureReason,
    attemptCount: dto.attemptCount,
    retryable: dto.retryable,
  },
});

export type FeedbackDelivery = ReturnType<typeof mapFeedbackSend>["delivery"];
export type FeedbackDeliveryState = FeedbackDelivery | {
  id: null;
  status: "pending";
  statusLabel: "전송 중";
  failureCode: null;
  failureReason: null;
  attemptCount: number;
  retryable: false;
};

export const feedbackDeliveryKey = (feedbackId: string, version: number) =>
  `${feedbackId}:${version}`;

export type FeedbackDeliveryHistory = ReturnType<typeof mapFeedbackDeliveryHistory>;
export const mapFeedbackDeliveryHistory = (dto: FeedbackDeliveryHistoryDto) => ({
  id: String(dto.deliveryId), feedbackId: String(dto.feedbackId), feedbackVersion: dto.feedbackVersion,
  guardianRelationId: String(dto.guardianRelationId), guardianId: String(dto.guardianId),
  recipientName: dto.recipientName, recipientPhone: dto.recipientPhone, content: dto.content,
  status: deliveries[dto.status].value, statusLabel: deliveries[dto.status].label,
  failureReason: dto.failureReason, attemptCount: dto.attemptCount,
  createdAt: dto.createdAt, sentAt: dto.sentAt,
});

const semesterStatuses = {
  CURRENT: "현재 학기",
  PAST: "지난 학기",
  UPCOMING: "예정 학기",
} as const;

const enrollmentStatuses = {
  ENROLLED: "수강 중",
  PAUSED: "일시 중지",
  WITHDRAWN: "수강 종료",
  COMPLETED: "수료",
} as const;

export type FeedbackSemester = ReturnType<typeof mapFeedbackSemester>;

export const mapFeedbackSemester = (dto: FeedbackSemesterDto) => ({
  id: String(dto.semesterId),
  name: dto.semesterName,
  startDate: dto.startDate,
  endDate: dto.endDate,
  weekCount: dto.weekCount,
  status: dto.status.toLowerCase() as Lowercase<typeof dto.status>,
  statusLabel: semesterStatuses[dto.status],
});

export const mapFeedbackSemesterPage = (dto: FeedbackSemesterPageDto) => ({
  items: dto.items.map(mapFeedbackSemester),
  pagination: {
    page: dto.page,
    size: dto.size,
    totalElements: dto.totalElements,
    totalPages: dto.totalPages,
  },
});

export type FeedbackTarget = ReturnType<typeof mapFeedbackTarget>;

export const mapFeedbackTarget = (dto: FeedbackTargetDto) => ({
  enrollmentId: String(dto.enrollmentId),
  enrollmentStatus: dto.enrollmentStatus.toLowerCase(),
  enrollmentStatusLabel: enrollmentStatuses[dto.enrollmentStatus],
  student: { id: String(dto.student.id), name: dto.student.name },
  semester: {
    id: String(dto.semester.id),
    name: dto.semester.name,
    startDate: dto.semester.startDate,
    endDate: dto.semester.endDate,
    status: dto.semester.status.toLowerCase(),
    statusLabel: semesterStatuses[dto.semester.status],
  },
  course: { id: String(dto.course.id), name: dto.course.name },
  instructor: dto.instructor === null
    ? null
    : { id: String(dto.instructor.id), name: dto.instructor.name },
  phases: dto.phases.map((phase) => ({
    phase: phases[phase.phase].value,
    phaseLabel: phases[phase.phase].label,
    feedbackId: phase.feedbackId === null ? null : String(phase.feedbackId),
    version: phase.version,
    status: targetStatuses[phase.status].value,
    statusLabel: targetStatuses[phase.status].label,
    dueDate: phase.dueDate ?? null,
    eligible: phase.eligible ?? phase.status !== "SKIPPED",
  })),
});

export const mapFeedbackTargetPage = (dto: FeedbackTargetPageDto) => ({
  items: dto.items.map(mapFeedbackTarget),
  pagination: {
    page: dto.page,
    size: dto.size,
    totalElements: dto.totalElements,
    totalPages: dto.totalPages,
  },
});
