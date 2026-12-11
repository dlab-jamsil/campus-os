import { useRef, useState } from "react";
import type { Lesson, LessonCollection } from "../../entities/models";
import type { MoveLessonPage } from "../../entities/lesson/api/lesson-management-repository";
import type {
  CurriculumItem,
  CurriculumMove,
} from "../../features/lessons/ClassroomCurriculum";

type Options = {
  chapters: Lesson[];
  collection: LessonCollection | null;
  current: CurriculumItem;
  onSaveCollection: (value: LessonCollection) => Promise<LessonCollection>;
  onMovePage: (value: MoveLessonPage) => Promise<void>;
  onGo: (item: CurriculumItem) => void;
  onNotify: (message: string) => void;
};

export function useCurriculumEditor({
  chapters,
  collection,
  current,
  onSaveCollection,
  onMovePage,
  onGo,
  onNotify,
}: Options) {
  const saveBeforeLeaving = useRef<(() => Promise<Lesson | undefined>) | null>(
    null,
  );
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const perform = async (action: (saved?: Lesson) => Promise<void>) => {
    if (locked.current) return false;
    locked.current = true;
    setBusy(true);
    setError("");
    try {
      const saved = await saveBeforeLeaving.current?.();
      if (saveBeforeLeaving.current && !saved) {
        setError("먼저 현재 페이지의 저장 상태를 확인해 주세요.");
        return false;
      }
      await action(saved);
      return true;
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "목차 변경을 저장하지 못했습니다.",
      );
      return false;
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };
  const move = (request: CurriculumMove) =>
    perform(async (saved) => {
      if (!collection) throw new Error("교안을 다시 열어 주세요.");
      const { item, destination, position } = request;
      if (!item.pageId) {
        const ids = collection.lessonIds.filter((id) => id !== item.chapterId);
        ids.splice(position - 1, 0, item.chapterId);
        if (ids.some((id, index) => id !== collection.lessonIds[index]))
          await onSaveCollection({ ...collection, lessonIds: ids });
      } else {
        const chapter = (id: string) =>
          saved?.id === id ? saved : chapters.find((ch) => ch.id === id);
        const source = chapter(item.chapterId),
          target = chapter(destination);
        if (source?.version == null || target?.version == null)
          throw new Error("챕터 정보를 다시 불러와 주세요.");
        await onMovePage({
          collectionId: collection.id,
          sourceLessonId: source.id,
          targetLessonId: target.id,
          sourceVersion: source.version,
          targetVersion: target.version,
          unitId: item.pageId,
          position,
        });
        if (
          current.pageId === item.pageId &&
          current.chapterId !== destination
        ) {
          onGo({ chapterId: destination, pageId: item.pageId });
        } else {
          setRevision((n) => n + 1);
        }
      }
      onNotify(
        item.pageId ? "페이지를 이동했습니다." : "챕터 순서를 저장했습니다.",
      );
    });
  return { saveBeforeLeaving, busy, revision, error, move, perform };
}
