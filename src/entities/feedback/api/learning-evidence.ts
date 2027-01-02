import { asArray, asId, asInteger, asIsoInstant, asNullableString, asRecord, asString } from "../../../shared/api/wire-contract";
import type { FeedbackRequester } from "./feedback-repository";

export type LearningEvidence = {
  collectionId: number; collectionTitle: string; title: string; level: number;
  label: string; note: string | null; confirmedAt: string;
};

export async function getLearningEvidence(requester: FeedbackRequester, enrollmentId: string, semesterId: string, signal: AbortSignal): Promise<LearningEvidence[]> {
  const id = asId(Number(enrollmentId), "enrollmentId");
  const semester = asId(Number(semesterId), "semesterId");
  const { data } = await requester.request(`/v1/feedback/enrollments/${id}/learning-evidence?semesterId=${semester}`, { signal });
  return asArray(asRecord(data).items, "items").map((raw, index) => {
    const path = `items[${index}]`, item = asRecord(raw, path);
    return {
      collectionId: asId(item.collectionId, path + ".collectionId"),
      collectionTitle: asString(item.collectionTitle, path + ".collectionTitle"),
      title: asString(item.title, path + ".title"),
      level: asInteger(item.level, path + ".level"),
      label: asString(item.label, path + ".label"),
      note: asNullableString(item.note, path + ".note"),
      confirmedAt: asIsoInstant(item.confirmedAt, path + ".confirmedAt"),
    };
  });
}
