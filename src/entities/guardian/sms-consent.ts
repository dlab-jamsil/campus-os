import { asEnumOr } from "../../shared/api/wire-contract";

/** Text message consent of one student–guardian relation. OPTED_OUT keeps the guardian out of every send. */
export type SmsConsentStatus = "UNKNOWN" | "OPTED_IN" | "OPTED_OUT";
const consentStatuses = ["UNKNOWN", "OPTED_IN", "OPTED_OUT"] as const;
/** Older servers omit the field and an unknown value cannot be changed safely, so both read as null. */
export const parseSmsConsentStatus = (value: unknown): SmsConsentStatus | null => asEnumOr(value, consentStatuses, null);
