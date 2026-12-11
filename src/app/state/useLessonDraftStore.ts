import { useMemo } from "react";
import type { LessonDraft, LessonDraftStore } from "../../entities/lesson/drafts";

/** Recovery copies only. The lesson API remains the source of saved content. */
export function useLessonDraftStore(scopeKey: string | null) {
  return useMemo<LessonDraftStore>(() => {
    const key = (id: string) => `lesson-draft:v1:${scopeKey}:${id}`;
    return {
      read(id) {
        if (!scopeKey) return null;
        const raw = localStorage.getItem(key(id));
        if (!raw) return null;
        const draft = JSON.parse(raw) as LessonDraft;
        if (draft.base?.id !== id || !Array.isArray(draft.units) || !draft.units.length
          || !draft.units.every(unit => typeof unit.title === "string" && Array.isArray(unit.blocks) && Array.isArray(unit.resources))
          || !Array.isArray(draft.markdownDrafts) || !draft.markdownDrafts.every(value => typeof value === "string")
          || typeof draft.lessonDraft?.title !== "string" || typeof draft.lessonDraft?.summary !== "string") {
          throw new Error("복구 사본을 읽지 못했습니다. 이 브라우저의 사본은 삭제하지 않았습니다.");
        }
        return draft;
      },
      write(id, draft) {
        if (!scopeKey) throw new Error("로그인 정보를 확인해 주세요.");
        if (draft) localStorage.setItem(key(id), JSON.stringify(draft));
        else localStorage.removeItem(key(id));
      },
    };
  }, [scopeKey]);
}
