import { ApiError } from "../../../shared/api/api-error";
import { asArray, asEnum, asId, asIsoInstant, asNonNegativeInteger, asNullableIsoInstant, asNullableString, asRecord, asString, WireContractError } from "../../../shared/api/wire-contract";
import type { LessonRequester } from "./lesson-material-repository";

function parseItem(value: unknown) {
  const item = asRecord(value, "assessment");
  const rubric = asArray(item.rubric, "rubric").map((value, index) => {
    const r = asRecord(value, "criterion");
    const level = asId(r.level, "level");
    if (level !== index + 1) throw new WireContractError("level", "sequential levels");
    return { level, label: asString(r.label, "label"), descriptor: asNullableString(r.descriptor, "descriptor") };
  });
  const level = (v: unknown, allowZero = false) => {
    if (v === null) return null;
    const n = allowZero ? asNonNegativeInteger(v, "level") : asId(v, "level");
    if (n > rubric.length) throw new WireContractError("level", "rubric level");
    return n;
  };
  return {
    objectiveKey: asString(item.objectiveKey, "objectiveKey"), title: asString(item.title, "title"),
    fingerprint: asString(item.fingerprint, "fingerprint"), rubric,
    suggestedLevel: level(item.suggestedLevel, true), confirmedLevel: level(item.confirmedLevel),
    confirmedAt: asNullableIsoInstant(item.confirmedAt, "confirmedAt"), note: asNullableString(item.note, "note"),
    evidence: asArray(item.evidence, "evidence").map(value => {
      const e = asRecord(value, "evidence");
      return {
        unitId: asId(e.unitId, "unitId"), chapterTitle: asString(e.chapterTitle, "chapterTitle"), pageTitle: asString(e.pageTitle, "pageTitle"),
        blockId: asString(e.blockId, "blockId"), attempts: asNonNegativeInteger(e.attempts, "attempts"),
        submittedAt: asIsoInstant(e.submittedAt, "submittedAt"), kind: asString(e.kind, "kind"),
        status: asEnum(e.status, ["CORRECT", "APPROVED", "INCORRECT", "REVISION", "ERROR", "PENDING"] as const, "status"),
      };
    }),
  };
}

type Target = { objectiveKey: string; fingerprint: string };
export function learningAssessment(requester: LessonRequester) {
  return async (studentId: number, collectionId: number, signal: AbortSignal, input?: Target | Target & { level: number; note: string }) => {
    const base = `/v1/learning-assessments/${asId(studentId, "studentId")}/${asId(collectionId, "collectionId")}`;
    const confirm = input && "level" in input;
    const suffix = !input ? "" : confirm ? "/confirm" : "/suggest";
    try {
      const { data } = await requester.request(base + suffix, { signal, method: !input ? "GET" : confirm ? "PUT" : "POST", body: input });
      return asArray(asRecord(data).items, "items").map(parseItem);
    } catch (e) {
      const status = e instanceof ApiError ? e.status : undefined;
      if (status === 409) throw new AssessmentConflict("학습 기록이나 평가가 바뀌었습니다. 최신 기록을 다시 불러와 주세요.");
      if (status === 403 || status === 404) throw new AssessmentConflict("평가 권한과 담당 교안을 확인해 주세요.");
      if (input && !confirm) throw new Error("AI 제안을 받지 못했습니다. 캠퍼스 AI 설정과 예산을 확인하거나 직접 평가해 주세요.");
      throw new Error(confirm ? "평가 저장 여부를 확인할 수 없습니다. 다시 불러와 주세요." : "평가를 불러오지 못했습니다.");
    }
  };
}
export class AssessmentConflict extends Error {}
