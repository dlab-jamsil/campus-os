import type { RefObject } from "react";
import type {
  Lesson,
  LessonAttachmentUpload,
  LessonCodeRunInput,
  LessonCodeRunResult,
  LessonCodeRuntimeQuery,
  LessonTutoringAccess,
} from "../../entities/models";
import type { LessonDraftStore } from "../../entities/lesson/drafts";
import type { SaveLessonDraft } from "../../entities/lesson/api/lesson-draft-repository";
export type LessonEditorProps = {
  previousChapter?: () => void;
  nextChapter?: { title: string; go: () => void };
  moving: boolean;
  chapterAction?: { key: number; kind: "add" | "settings" };
  onChapterActionDone: () => void;
  headerHost: HTMLDivElement | null;
  editing: boolean;
  canEdit: boolean;
  saveBeforeLeaving: RefObject<(() => Promise<Lesson | undefined>) | null>;
  onChangeEditing: (editing: boolean) => void;
  onLoadSavedLesson: (lessonId: string) => Promise<Lesson>;
  draftStore: LessonDraftStore;
  onSaveDraft: (input: SaveLessonDraft) => Promise<Lesson>;
  activeUnitId?: string | null;
  isPending: boolean;
  lesson: Lesson;
  onActiveUnitChange?: (unitId: string, replace?: boolean) => void;
  onNotify: (message: string) => void;
  onRunCode: (input: LessonCodeRunInput) => Promise<LessonCodeRunResult>;
  onUploadAttachment: (input: {
    file: File;
    onProgress?: (percent: number) => void;
    signal?: AbortSignal;
  }) => Promise<LessonAttachmentUpload>;
  runtimeQuery?: LessonCodeRuntimeQuery;
  tutoring?: LessonTutoringAccess;
};
