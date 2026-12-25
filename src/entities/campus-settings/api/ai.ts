import { asArray, asBoolean, asEnumOr, asNonNegativeInteger, asRecord, asString, WireContractError } from "../../../shared/api/wire-contract";
import { purposes, type AiSettings, type Purpose } from "../ai";
import type { CampusSettingsRequester } from "./campus-settings-repository";

// 서버가 새 목적을 추가해도 설정·사용량 전체를 버리지 않는다(작성 도우미 상태 parser와 같은 규칙).
const budgetStates = ["OK", "NEAR_LIMIT", "EXHAUSTED"] as const;
const knownPurpose = (value: string) => asEnumOr(value, purposes, null);

export function parseAiSettings(value: unknown): AiSettings {
  const record = asRecord(value);
  const values = [...new Set(asArray(record.purposes, "aiAssist.purposes").map(item => asString(item, "aiAssist.purposes[]")))];
  return {
    enabled: asBoolean(record.enabled, "aiAssist.enabled"),
    purposes: values.flatMap(item => knownPurpose(item) ?? []),
    otherPurposes: values.filter(item => !knownPurpose(item)),
    dailyLimitPerAccount: asNonNegativeInteger(record.dailyLimitPerAccount, "dailyLimitPerAccount"),
    monthlyBudgetMicroUsd: asNonNegativeInteger(record.monthlyBudgetMicroUsd, "monthlyBudgetMicroUsd"),
  };
}

function rate(value: unknown) {
  if (typeof value !== "number" || !(value >= 0 && value <= 1)) throw new WireContractError("rate", "0..1");
  return value;
}

type UsageRow = { purpose: Purpose | null; requests: number; success: number; insertion: number; cost: number };
const clampRate = (value: number) => Math.min(1, Math.max(0, value));

/**
 * 모르는 목적 행을 맨 끝 한 행으로 합친다. 서버 계약상 성공률은 요청 중 성공 비율,
 * 삽입률은 성공 건 중 삽입 비율이므로 각각 요청 수·성공 건수로 가중한다.
 */
function mergeOtherRows(rows: UsageRow[]): UsageRow[] {
  const others = rows.filter(row => row.purpose === null);
  if (others.length < 2) return [...rows.filter(row => row.purpose !== null), ...others];
  const requests = others.reduce((sum, row) => sum + row.requests, 0);
  const successes = others.reduce((sum, row) => sum + row.requests * row.success, 0);
  const inserted = others.reduce((sum, row) => sum + row.requests * row.success * row.insertion, 0);
  return [...rows.filter(row => row.purpose !== null), {
    purpose: null, requests,
    success: requests > 0 ? clampRate(successes / requests) : 0,
    insertion: successes > 0 ? clampRate(inserted / successes) : 0,
    cost: others.reduce((sum, row) => sum + row.cost, 0),
  }];
}

/** 저장 body. 모르는 목적도 켜진 그대로 돌려보낸다. */
export const toAiSettingsBody = ({ otherPurposes, purposes: known, ...rest }: AiSettings) =>
  ({ ...rest, purposes: [...known, ...otherPurposes] });

export function createAiQueries(requester: CampusSettingsRequester) {
  return {
    async status(signal: AbortSignal) {
      const data = asRecord((await requester.request("/v1/ai-assist/status", { signal })).data);
      return {
        enabled: asBoolean(data.enabled, "enabled"),
        providerReady: asBoolean(data.providerReady, "providerReady"),
        remainingToday: asNonNegativeInteger(data.remainingToday, "remainingToday"),
        // 설정 화면은 모르는 예산 상태를 소진으로 단정하지 않고 확인할 수 없음으로 구분한다.
        // (작성 도우미 진입 parser는 사용을 막기 위해 EXHAUSTED로 본다.)
        budget: asEnumOr(data.campusBudgetState, budgetStates, "UNKNOWN"),
      };
    },
    async usage(signal: AbortSignal) {
      const data = asRecord((await requester.request("/v1/ai-assist/usage", { signal })).data);
      return {
        month: asString(data.month, "month"),
        budget: asNonNegativeInteger(data.monthlyBudgetMicroUsd, "monthlyBudgetMicroUsd"),
        committed: asNonNegativeInteger(data.committedMicroUsd, "committedMicroUsd"),
        rows: mergeOtherRows(asArray(data.purposes, "purposes").map(value => {
          const row = asRecord(value);
          return {
            /** null이면 이 화면이 모르는 목적이다. */
            purpose: knownPurpose(asString(row.purpose, "purposes[].purpose")),
            requests: asNonNegativeInteger(row.requests, "requests"),
            success: rate(row.successRate),
            insertion: rate(row.insertionRate),
            cost: asNonNegativeInteger(row.costMicroUsd, "costMicroUsd"),
          };
        })),
      };
    },
  };
}

export type AiQueries = ReturnType<typeof createAiQueries>;
