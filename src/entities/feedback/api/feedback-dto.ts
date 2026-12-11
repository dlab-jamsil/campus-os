import {
  asArray,
  asBoolean,
  asEnum,
  asId,
  asIsoDate,
  asIsoInstant,
  asNonNegativeInteger,
  asNullableId,
  asNullableIsoInstant,
  asNullableString,
  asRecord,
  asString,
  parsePageFields,
  WireContractError,
  type IsoDate,
  type IsoInstant,
  type PageDto,
} from "../../../shared/api/wire-contract";

export const feedbackPhaseDtoValues = ["BEGINNING", "MIDDLE", "ENDING"] as const;
export const feedbackStatusDtoValues = ["DRAFT", "SENT"] as const;
export const feedbackTargetStatusDtoValues = ["REQUIRED", "DRAFT", "SENT", "SKIPPED"] as const;
export const feedbackDeliveryStatusDtoValues = ["PENDING", "SENT", "FAILED", "UNKNOWN"] as const;
export const feedbackSemesterStatusDtoValues = ["CURRENT", "PAST", "UPCOMING"] as const;
export const enrollmentStatusDtoValues = ["ENROLLED", "PAUSED", "WITHDRAWN", "COMPLETED"] as const;
export const feedbackContactChannelDtoValues = ["PHONE", "KAKAO", "IN_PERSON", "OTHER"] as const;

export type FeedbackPhaseDto = (typeof feedbackPhaseDtoValues)[number];
export type FeedbackStatusDto = (typeof feedbackStatusDtoValues)[number];
export type FeedbackTargetStatusDto = (typeof feedbackTargetStatusDtoValues)[number];
export type FeedbackDeliveryStatusDto = (typeof feedbackDeliveryStatusDtoValues)[number];
export type FeedbackSemesterStatusDto = (typeof feedbackSemesterStatusDtoValues)[number];
export type FeedbackContactChannelDto = (typeof feedbackContactChannelDtoValues)[number];

export type FeedbackContactDto = {
  id: number;
  enrollmentId: number;
  semesterId: number;
  phase: FeedbackPhaseDto;
  channel: FeedbackContactChannelDto;
  guardianRelationId: number | null;
  guardianNameSnapshot: string | null;
  actorAccountId: number;
  actorNameSnapshot: string;
  contactedAt: IsoInstant;
  note: string;
  createdAt: IsoInstant;
};

export type FeedbackContactPageDto = PageDto<FeedbackContactDto>;

export type FeedbackDto = {
  feedbackId: number;
  enrollmentId: number;
  semesterId: number;
  semesterName: string;
  phase: FeedbackPhaseDto;
  courseId: number;
  courseCode: string;
  courseName: string;
  authorAccountId: number;
  authorName: string;
  status: FeedbackStatusDto;
  body: string;
  authoredAt: IsoInstant;
  sentAt: IsoInstant | null;
  version: number;
};

export type FeedbackPageDto = PageDto<FeedbackDto>;

export type FeedbackSendDto = {
  feedback: FeedbackDto;
  deliveryId: number;
  deliveryStatus: FeedbackDeliveryStatusDto;
  failureCode: string | null;
  failureReason: string | null;
  attemptCount: number;
  retryable: boolean;
};

export type FeedbackDeliveryHistoryDto = {
  deliveryId: number; feedbackId: number; feedbackVersion: number; guardianRelationId: number;
  guardianId: number; recipientName: string; recipientPhone: string; content: string;
  status: FeedbackDeliveryStatusDto; failureReason: string | null; attemptCount: number;
  createdAt: IsoInstant; sentAt: IsoInstant | null;
};
export type FeedbackDeliveryHistoryPageDto = PageDto<FeedbackDeliveryHistoryDto>;

export type FeedbackSemesterDto = {
  semesterId: number;
  semesterName: string;
  startDate: IsoDate;
  endDate: IsoDate | null;
  weekCount: number;
  status: FeedbackSemesterStatusDto;
};

export type FeedbackSemesterPageDto = PageDto<FeedbackSemesterDto>;

export type FeedbackTargetPhaseDto = {
  phase: FeedbackPhaseDto;
  feedbackId: number | null;
  version: number | null;
  status: FeedbackTargetStatusDto;
  dueDate?: IsoDate | null;
  eligible?: boolean;
};

export type FeedbackTargetDto = {
  enrollmentId: number;
  enrollmentStatus: (typeof enrollmentStatusDtoValues)[number];
  student: { id: number; name: string };
  semester: {
    id: number;
    name: string;
    startDate: IsoDate;
    endDate: IsoDate | null;
    status: FeedbackSemesterStatusDto;
  };
  course: { id: number; name: string };
  instructor: { id: number; name: string } | null;
  phases: FeedbackTargetPhaseDto[];
};

export type FeedbackTargetPageDto = PageDto<FeedbackTargetDto>;

export const parseFeedbackDto = (value: unknown, path = "response"): FeedbackDto => {
  const record = asRecord(value, path);
  return {
    feedbackId: asId(record.feedbackId, `${path}.feedbackId`),
    enrollmentId: asId(record.enrollmentId, `${path}.enrollmentId`),
    semesterId: asId(record.semesterId, `${path}.semesterId`),
    semesterName: asString(record.semesterName, `${path}.semesterName`),
    phase: asEnum(record.phase, feedbackPhaseDtoValues, `${path}.phase`),
    courseId: asId(record.courseId, `${path}.courseId`),
    courseCode: asString(record.courseCode, `${path}.courseCode`),
    courseName: asString(record.courseName, `${path}.courseName`),
    authorAccountId: asId(record.authorAccountId, `${path}.authorAccountId`),
    authorName: asString(record.authorName, `${path}.authorName`),
    status: asEnum(record.status, feedbackStatusDtoValues, `${path}.status`),
    body: asString(record.body, `${path}.body`),
    authoredAt: asIsoInstant(record.authoredAt, `${path}.authoredAt`),
    sentAt: asNullableIsoInstant(record.sentAt, `${path}.sentAt`),
    version: asNonNegativeInteger(record.version, `${path}.version`),
  };
};

export const parseFeedbackPageDto = (value: unknown): FeedbackPageDto => {
  const record = asRecord(value);
  return {
    items: asArray(record.items, "response.items").map((item, index) =>
      parseFeedbackDto(item, `response.items[${index}]`)),
    ...parsePageFields(record, "response"),
  };
};

export const parseFeedbackSendDto = (value: unknown): FeedbackSendDto => {
  const record = asRecord(value);
  return {
    feedback: parseFeedbackDto(record.feedback, "response.feedback"),
    deliveryId: asId(record.deliveryId, "response.deliveryId"),
    deliveryStatus: asEnum(
      record.deliveryStatus,
      feedbackDeliveryStatusDtoValues,
      "response.deliveryStatus",
    ),
    failureCode: asNullableString(record.failureCode, "response.failureCode"),
    failureReason: asNullableString(record.failureReason, "response.failureReason"),
    attemptCount: asNonNegativeInteger(record.attemptCount, "response.attemptCount"),
    retryable: asBoolean(record.retryable, "response.retryable"),
  };
};

export const parseFeedbackDeliveryHistoryPageDto = (value: unknown): FeedbackDeliveryHistoryPageDto => {
  const record = asRecord(value);
  return {
    items: asArray(record.items, "response.items").map((item, index) => {
      const delivery = asRecord(item, `response.items[${index}]`);
      return {
        deliveryId: asId(delivery.deliveryId, `response.items[${index}].deliveryId`),
        feedbackId: asId(delivery.feedbackId, `response.items[${index}].feedbackId`),
        feedbackVersion: asNonNegativeInteger(delivery.feedbackVersion, `response.items[${index}].feedbackVersion`),
        guardianRelationId: asId(delivery.guardianRelationId, `response.items[${index}].guardianRelationId`),
        guardianId: asId(delivery.guardianId, `response.items[${index}].guardianId`),
        recipientName: asString(delivery.recipientName, `response.items[${index}].recipientName`),
        recipientPhone: asString(delivery.recipientPhone, `response.items[${index}].recipientPhone`),
        content: asString(delivery.content, `response.items[${index}].content`),
        status: asEnum(delivery.status, feedbackDeliveryStatusDtoValues, `response.items[${index}].status`),
        failureReason: asNullableString(delivery.failureReason, `response.items[${index}].failureReason`),
        attemptCount: asNonNegativeInteger(delivery.attemptCount, `response.items[${index}].attemptCount`),
        createdAt: asIsoInstant(delivery.createdAt, `response.items[${index}].createdAt`),
        sentAt: asNullableIsoInstant(delivery.sentAt, `response.items[${index}].sentAt`),
      };
    }),
    ...parsePageFields(record, "response"),
  };
};

const parseNamedId = (value: unknown, path: string) => {
  const record = asRecord(value, path);
  return {
    id: asId(record.id, `${path}.id`),
    name: asString(record.name, `${path}.name`),
  };
};

export const parseFeedbackSemesterDto = (
  value: unknown,
  path: string,
): FeedbackSemesterDto => {
  const record = asRecord(value, path);
  return {
    semesterId: asId(record.semesterId, `${path}.semesterId`),
    semesterName: asString(record.semesterName, `${path}.semesterName`),
    startDate: asIsoDate(record.startDate, `${path}.startDate`),
    endDate: record.endDate === null ? null : asIsoDate(record.endDate, `${path}.endDate`),
    weekCount: asNonNegativeInteger(record.weekCount, `${path}.weekCount`),
    status: asEnum(record.status, feedbackSemesterStatusDtoValues, `${path}.status`),
  };
};

export const parseFeedbackSemesterPageDto = (value: unknown): FeedbackSemesterPageDto => {
  const record = asRecord(value);
  return {
    items: asArray(record.items, "response.items").map((item, index) =>
      parseFeedbackSemesterDto(item, `response.items[${index}]`)),
    ...parsePageFields(record, "response"),
  };
};

const parseTargetPhase = (value: unknown, path: string): FeedbackTargetPhaseDto => {
  const record = asRecord(value, path);
  const result = {
    phase: asEnum(record.phase, feedbackPhaseDtoValues, `${path}.phase`),
    feedbackId: asNullableId(record.feedbackId, `${path}.feedbackId`),
    version: record.version === null
      ? null
      : asNonNegativeInteger(record.version, `${path}.version`),
    status: asEnum(record.status, feedbackTargetStatusDtoValues, `${path}.status`),
    dueDate: record.dueDate === undefined || record.dueDate === null ? null : asIsoDate(record.dueDate, `${path}.dueDate`),
    eligible: record.eligible === undefined ? record.status !== "SKIPPED" : asBoolean(record.eligible, `${path}.eligible`),
  };
  const required = result.status === "REQUIRED";
  const hasFeedback = result.feedbackId !== null || result.version !== null;
  if (
    (required && hasFeedback)
    || (result.status === "DRAFT" && (result.feedbackId === null || result.version === null))
    || ((result.status === "SENT" || result.status === "SKIPPED") && hasFeedback && (result.feedbackId === null || result.version === null))
  ) {
    throw new WireContractError(
      path,
      "REQUIRED or contact-only SENT with null IDs, otherwise paired feedbackId and version",
    );
  }
  return result;
};

export const parseFeedbackContactDto = (
  value: unknown,
  path = "response",
): FeedbackContactDto => {
  const record = asRecord(value, path);
  return {
    id: asId(record.id, `${path}.id`),
    enrollmentId: asId(record.enrollmentId, `${path}.enrollmentId`),
    semesterId: asId(record.semesterId, `${path}.semesterId`),
    phase: asEnum(record.phase, feedbackPhaseDtoValues, `${path}.phase`),
    channel: asEnum(record.channel, feedbackContactChannelDtoValues, `${path}.channel`),
    guardianRelationId: asNullableId(record.guardianRelationId, `${path}.guardianRelationId`),
    guardianNameSnapshot: asNullableString(record.guardianNameSnapshot, `${path}.guardianNameSnapshot`),
    actorAccountId: asId(record.actorAccountId, `${path}.actorAccountId`),
    actorNameSnapshot: asString(record.actorNameSnapshot, `${path}.actorNameSnapshot`),
    contactedAt: asIsoInstant(record.contactedAt, `${path}.contactedAt`),
    note: asString(record.note, `${path}.note`),
    createdAt: asIsoInstant(record.createdAt, `${path}.createdAt`),
  };
};

export const parseFeedbackContactPageDto = (value: unknown): FeedbackContactPageDto => {
  const record = asRecord(value);
  return {
    items: asArray(record.items, "response.items").map((item, index) =>
      parseFeedbackContactDto(item, `response.items[${index}]`)),
    ...parsePageFields(record, "response"),
  };
};
export const parseFeedbackTargetDto = (value: unknown, path: string): FeedbackTargetDto => {
  const record = asRecord(value, path);
  const semesterRecord = asRecord(record.semester, `${path}.semester`);
  const instructor = record.instructor === null
    ? null
    : parseNamedId(record.instructor, `${path}.instructor`);
  const phases = asArray(record.phases, `${path}.phases`).map((item, index) =>
    parseTargetPhase(item, `${path}.phases[${index}]`));

  if (
    phases.length === 0
    || phases.length > feedbackPhaseDtoValues.length
    || new Set(phases.map((phase) => phase.phase)).size !== phases.length
  ) {
    throw new WireContractError(`${path}.phases`, "one or more unique feedback phases");
  }

  return {
    enrollmentId: asId(record.enrollmentId, `${path}.enrollmentId`),
    enrollmentStatus: asEnum(
      record.enrollmentStatus,
      enrollmentStatusDtoValues,
      `${path}.enrollmentStatus`,
    ),
    student: parseNamedId(record.student, `${path}.student`),
    semester: {
      id: asId(semesterRecord.id, `${path}.semester.id`),
      name: asString(semesterRecord.name, `${path}.semester.name`),
      startDate: asIsoDate(semesterRecord.startDate, `${path}.semester.startDate`),
      endDate: semesterRecord.endDate === null
        ? null
        : asIsoDate(semesterRecord.endDate, `${path}.semester.endDate`),
      status: asEnum(
        semesterRecord.status,
        feedbackSemesterStatusDtoValues,
        `${path}.semester.status`,
      ),
    },
    course: parseNamedId(record.course, `${path}.course`),
    instructor,
    phases,
  };
};

export const parseFeedbackTargetPageDto = (
  value: unknown,
  expectedPhase?: FeedbackPhaseDto,
): FeedbackTargetPageDto => {
  const record = asRecord(value);
  const items = asArray(record.items, "response.items").map((item, index) =>
    parseFeedbackTargetDto(item, `response.items[${index}]`));

  items.forEach((item, index) => {
    const actual = item.phases.map((phase) => phase.phase);
    const invalidFilteredPhase = expectedPhase
      && (actual.length !== 1 || actual[0] !== expectedPhase);
    const invalidFullPhaseSet = !expectedPhase
      && (
        actual.length !== feedbackPhaseDtoValues.length
        || feedbackPhaseDtoValues.some((phase) => !actual.includes(phase))
      );
    if (invalidFilteredPhase || invalidFullPhaseSet) {
      throw new WireContractError(
        `response.items[${index}].phases`,
        expectedPhase ? `exactly ${expectedPhase}` : "BEGINNING, MIDDLE and ENDING exactly once",
      );
    }
  });

  return { items, ...parsePageFields(record, "response") };
};
