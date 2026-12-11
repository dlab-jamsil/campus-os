import { asArray, asBoolean, asEnum, asId, asNonNegativeInteger, asNullableIsoInstant, asRecord } from "../../../shared/api/wire-contract";
import type { PageProgressSummary, ProgressSummary } from "../progress-summary";
import type { LessonRequester } from "./lesson-material-repository";

export async function getProgressSummary(requester: LessonRequester, signal: AbortSignal): Promise<ProgressSummary> {
  const { data } = await requester.request("/v1/lessons/progress-summary", { signal });
  return Object.fromEntries(asArray(data, "progress").map(value => {
    const chapter = asRecord(value);
    const lessonId = String(asId(chapter.lessonId, "lessonId"));
    const units = asArray(chapter.units, "units").map((raw): PageProgressSummary => {
      const unit = asRecord(raw);
      return {
        unitId: String(asId(unit.unitId, "unitId")),
        visitedAt: asNullableIsoInstant(unit.visitedAt, "visitedAt"),
        completedAt: asNullableIsoInstant(unit.completedAt, "completedAt"),
        finalResult: unit.finalResult == null ? null : asEnum(unit.finalResult, ["CORRECT", "INCORRECT", "EXECUTION_ERROR", "READ"] as const, "finalResult"),
        completionType: asBoolean(unit.completedBySubmission, "completedBySubmission") ? "SUBMISSION" : "READING",
        graded: asBoolean(unit.graded, "graded"),
        score: unit.score == null ? null : asNonNegativeInteger(unit.score, "score"),
        answers: asArray(unit.answerStatuses, "answerStatuses").map(value => ({
          status: asEnum(value, ["CORRECT", "INCORRECT", "PENDING", "APPROVED", "REVISION"] as const, "answerStatus"),
        })),
      };
    });
    return [lessonId, { lessonId, units }];
  }));
}
