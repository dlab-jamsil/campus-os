import { asArray, asEnum, asId, asIsoInstant, asNonNegativeInteger, asNullableIsoInstant, asNullableString, asRecord, asString } from "../../shared/api/wire-contract";

// BE #430: 오늘 출결의 미도착·지각 행에 붙는 연락 대상. id는 서버가 만든 불투명 문자열이다.
export const contactTaskReasons = ["ATTENDANCE_NOT_ARRIVED", "ATTENDANCE_LATE"] as const;
export const contactTaskStatuses = ["PENDING", "COMPLETED"] as const;

export type ContactTaskReason = (typeof contactTaskReasons)[number];
export type ContactTaskStatus = (typeof contactTaskStatuses)[number];
export type ContactTaskActor = { accountId: string; name: string };

export type ContactTask = {
  id: string;
  reason: ContactTaskReason;
  status: ContactTaskStatus;
  completedAt: string | null;
  completedBy: ContactTaskActor | null;
  version: number;
};

const parseActor = (value: unknown, path: string): ContactTaskActor | null => {
  if (value === null || value === undefined) return null;
  const record = asRecord(value, path);
  return { accountId: String(asId(record.accountId, `${path}.accountId`)), name: asString(record.name, `${path}.name`) };
};

export const parseContactTask = (value: unknown, path: string): ContactTask => {
  const record = asRecord(value, path);
  return {
    id: asString(record.id, `${path}.id`),
    reason: asEnum(record.reason, contactTaskReasons, `${path}.reason`),
    status: asEnum(record.status, contactTaskStatuses, `${path}.status`),
    completedAt: asNullableIsoInstant(record.completedAt, `${path}.completedAt`),
    completedBy: parseActor(record.completedBy, `${path}.completedBy`),
    version: asNonNegativeInteger(record.version, `${path}.version`),
  };
};

// 구 BE 응답에는 contactTask가 없다. 필드 부재와 null은 모두 '완료 기록 불가'로 본다.
export const parseOptionalContactTask = (value: unknown, path: string): ContactTask | null =>
  value === null || value === undefined ? null : parseContactTask(value, path);

// 결과 메모는 목록에 싣지 않고 완료 응답과 이력에서만 받는다. 서버 제한과 같은 길이로 입력을 막는다.
export const CONTACT_NOTE_MAX_LENGTH = 500;

export type ContactTaskHistoryEntry = { version: number; completedAt: string; completedBy: ContactTaskActor | null; note: string | null };
export type ContactTaskHistory = { id: string; reason: ContactTaskReason; status: ContactTaskStatus; version: number; items: ContactTaskHistoryEntry[] };

export const parseContactTaskHistory = (value: unknown, path: string): ContactTaskHistory => {
  const record = asRecord(value, path);
  return {
    id: asString(record.id, `${path}.id`),
    reason: asEnum(record.reason, contactTaskReasons, `${path}.reason`),
    status: asEnum(record.status, contactTaskStatuses, `${path}.status`),
    version: asNonNegativeInteger(record.version, `${path}.version`),
    // 서버는 최신순으로 준다. 화면도 그 순서를 그대로 쓴다.
    items: asArray(record.items, `${path}.items`).map((item, index) => {
      const entry = asRecord(item, `${path}.items[${index}]`);
      return {
        version: asNonNegativeInteger(entry.version, `${path}.items[${index}].version`),
        completedAt: asIsoInstant(entry.completedAt, `${path}.items[${index}].completedAt`),
        completedBy: parseActor(entry.completedBy, `${path}.items[${index}].completedBy`),
        note: asNullableString(entry.note, `${path}.items[${index}].note`),
      };
    }),
  };
};
