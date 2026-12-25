import { asArray, asBoolean, asEnumOr, asNonNegativeInteger, asRecord, asString, WireContractError } from "../../../shared/api/wire-contract";
import { purposes, type AiSettings } from "../ai";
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
        // 모르는 예산 상태는 사용할 수 없는 쪽으로 본다(작성 도우미 상태 parser와 같다).
        budget: asEnumOr(data.campusBudgetState, budgetStates, "EXHAUSTED"),
      };
    },
    async usage(signal: AbortSignal) {
      const data = asRecord((await requester.request("/v1/ai-assist/usage", { signal })).data);
      return {
        month: asString(data.month, "month"),
        budget: asNonNegativeInteger(data.monthlyBudgetMicroUsd, "monthlyBudgetMicroUsd"),
        committed: asNonNegativeInteger(data.committedMicroUsd, "committedMicroUsd"),
        rows: asArray(data.purposes, "purposes").map(value => {
          const row = asRecord(value);
          return {
            /** null이면 이 화면이 모르는 목적이다. */
            purpose: knownPurpose(asString(row.purpose, "purposes[].purpose")),
            requests: asNonNegativeInteger(row.requests, "requests"),
            success: rate(row.successRate),
            insertion: rate(row.insertionRate),
            cost: asNonNegativeInteger(row.costMicroUsd, "costMicroUsd"),
          };
        }),
      };
    },
  };
}

export type AiQueries = ReturnType<typeof createAiQueries>;
