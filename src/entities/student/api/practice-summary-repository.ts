import type { AuthenticatedRequester } from "../../schedule/api/schedule-repository";
import { asNonNegativeInteger, asRecord, asString } from "../../../shared/api/wire-contract";

export function practicePeriod(today: string) {
  const end = Date.parse(today);
  const daysAgo = (count: number) => new Date(end - count * 86_400_000).toISOString().slice(0, 10);
  return { from: daysAgo(7), through: daysAgo(1) };
}

export function parsePracticeSummary(value: unknown) {
  const row = asRecord(value);
  const score = row.learningScore === null && row.maxScore === null && row.policyVersion === null ? null : {
    value: asNonNegativeInteger(row.learningScore, "learningScore"),
    maximum: asNonNegativeInteger(row.maxScore, "maxScore"),
    policy: asString(row.policyVersion, "policyVersion"),
  };
  return {
    solved: asNonNegativeInteger(row.solvedCount, "solvedCount"),
    attempts: asNonNegativeInteger(row.attemptCount, "attemptCount"),
    passes: asNonNegativeInteger(row.passCount, "passCount"),
    activeMs: asNonNegativeInteger(row.activeMs, "activeMs"),
    score,
  };
}

export type PracticeSummaryData = ReturnType<typeof parsePracticeSummary>;

export async function getPracticeSummary(requester: AuthenticatedRequester, studentId: string, today: string, signal: AbortSignal) {
  const period = new URLSearchParams(practicePeriod(today));
  const response = await requester.request(`/v1/students/${encodeURIComponent(studentId)}/practice-summary?${period}`, { signal, cache: "no-store" });
  return parsePracticeSummary(response.data);
}
