import { useMemo } from "react";
import { objectiveRepository } from "../../entities/objective/api/objective-repository";
import { objectiveError } from "../../entities/objective/api/objective-error";
import type { ObjectiveOwner, ObjectiveSetInput } from "../../entities/objective/model/objective";
import type { ApiClient } from "../../shared/api/api-client";
import { ApiError } from "../../shared/api/api-error";

export type ObjectiveAccess = {
  requester: ApiClient;
  scopeKey: string;
  editCollection: boolean;
  editCourse: boolean;
};

// Queries are lazy so opening an unrelated screen never loads objectives.
export function useObjectives(access: ObjectiveAccess | null) {
  const { requester, scopeKey, editCollection, editCourse } = access ?? {};
  return useMemo(() => {
    if (!requester) return null;
    const repository = objectiveRepository(requester);
    const canEdit = (owner: ObjectiveOwner) => owner.ownerType === "COURSE" ? !!editCourse : !!editCollection;
    return {
      ...repository, scopeKey, canEdit, error: objectiveError,
      async save(owner: ObjectiveOwner, input: ObjectiveSetInput) {
        if (!canEdit(owner)) throw new ApiError({ kind: "forbidden", status: 403, message: "평가지표를 수정할 권한이 없어요." });
        return repository.save(owner, input);
      },
    };
  }, [requester, scopeKey, editCollection, editCourse]);
}
