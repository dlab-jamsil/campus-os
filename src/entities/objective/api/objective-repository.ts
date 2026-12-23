import type { ApiClient } from "../../../shared/api/api-client";
import { asId, asNonNegativeInteger } from "../../../shared/api/wire-contract";
import type { ObjectiveOwner, ObjectiveSetInput } from "../model/objective";
import { parseHistory, parseRevision, parseSet, parseSources } from "./objective-dto";

const path = (owner: ObjectiveOwner) => owner.ownerType === "COURSE"
  ? `/v1/academic/courses/${asId(Number(owner.courseId), "courseId")}/objectives`
  : `/v1/lesson-collections/${asId(Number(owner.collectionId), "collectionId")}/objectives`;

export function objectiveRepository(client: ApiClient) {
  return {
    async load(owner: ObjectiveOwner, signal?: AbortSignal) {
      return parseSet((await client.request(path(owner), { signal })).data, owner);
    },
    async save(owner: ObjectiveOwner, input: ObjectiveSetInput) {
      // A loaded set can be edited directly. Never send server-computed levels or sequence.
      const items = input.items.map(({ objectiveKey, title, description, weight, rubric, lessonIds }) => ({
        objectiveKey, title, description, weight,
        rubric: rubric.map(({ level, label, descriptor }) => ({ level, label, descriptor })),
        lessonIds: lessonIds?.map(value => asId(Number(value), "lessonId")),
      }));
      const body = { version: input.version, items };
      return parseSet((await client.request(path(owner), { method: "PUT", body })).data, owner);
    },
    async revisions(owner: ObjectiveOwner, page = 0, size = 20, signal?: AbortSignal) {
      const url = `${path(owner)}/revisions?page=${asNonNegativeInteger(page, "page")}&size=${asId(size, "size")}`;
      return parseHistory((await client.request(url, { signal })).data);
    },
    async revision(owner: ObjectiveOwner, revision: number, signal?: AbortSignal) {
      const url = `${path(owner)}/revisions/${asId(revision, "revision")}`;
      return parseRevision((await client.request(url, { signal })).data, owner, revision);
    },
    async sources(courseId: string, signal?: AbortSignal) {
      const url = path({ ownerType: "COURSE", courseId, collectionId: null });
      return parseSources((await client.request(`${url}/sources`, { signal })).data, courseId);
    },
  };
}
