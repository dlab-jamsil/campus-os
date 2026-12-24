import { asArray, asBoolean, asEnum, asNonNegativeInteger, asRecord, asString, WireContractError } from "../../../shared/api/wire-contract";
import { purposes, type AiSettings } from "../ai";
import type { CampusSettingsRequester } from "./campus-settings-repository";

export function parseAiSettings(value: unknown): AiSettings {
  const record = asRecord(value);
  return {
    enabled: asBoolean(record.enabled, "aiAssist.enabled"),
    purposes: asArray(record.purposes, "aiAssist.purposes").map(item => asEnum(item, purposes, "purpose")),
    dailyLimitPerAccount: asNonNegativeInteger(record.dailyLimitPerAccount, "dailyLimitPerAccount"),
    monthlyBudgetMicroUsd: asNonNegativeInteger(record.monthlyBudgetMicroUsd, "monthlyBudgetMicroUsd"),
  };
}

function rate(value: unknown) {
  if (typeof value !== "number" || !(value >= 0 && value <= 1)) throw new WireContractError("rate", "0..1");
  return value;
}

export function createAiQueries(requester: CampusSettingsRequester) {
  return {
    async status(signal: AbortSignal) {
      const data = asRecord((await requester.request("/v1/ai-assist/status", { signal })).data);
      return {
        enabled: asBoolean(data.enabled, "enabled"),
        providerReady: asBoolean(data.providerReady, "providerReady"),
        remainingToday: asNonNegativeInteger(data.remainingToday, "remainingToday"),
        budget: asEnum(data.campusBudgetState, ["OK", "NEAR_LIMIT", "EXHAUSTED"] as const, "campusBudgetState"),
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
            purpose: asEnum(row.purpose, purposes, "purpose"),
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
