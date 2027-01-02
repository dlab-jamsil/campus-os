import { getProgressSummary } from "../../entities/lesson/api/progress-summary-repository";
import { classroomStudio } from "../../entities/lesson/classroom-studio";
import { loadSavedLesson as readSavedLesson, saveLessonDraft, type SaveLessonDraft } from "../../entities/lesson/api/lesson-draft-repository";
import { issueLessonCodeSession } from "../../entities/lesson/api/lesson-code-session-repository";
import type { LessonCodeSessionInput } from "../../entities/lesson/code-session";
import { useLessonDraftStore } from "./useLessonDraftStore";
import { getLessonLearning, recordLessonActivity, reviewLessonAnswer, submitLessonAnswer, visitLessonPage } from "../../entities/lesson/api/lesson-learning-repository";
import { getLessonLearningSummary, getLessonReviewQueue } from "../../entities/lesson/api/lesson-learning-summary-repository";
import type { LessonLearningAccess } from "../../entities/lesson/learning";
import { getLessonLibrarySummary } from "../../entities/lesson/api/lesson-library-repository";
import type { LessonLibraryAccess } from "../../entities/lesson/library-summary";
import { getMyLearning } from "../../entities/lesson/api/lesson-my-learning-repository";
import type { LoadMyLearning } from "../../entities/lesson/my-learning";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CourseDefinition, Lesson, LessonCodeRunInput, LessonCodeSubmissionInput, LessonCollection } from "../../entities/models";
import {
  addLessonCollectionChapter, completeLessonUnit, getLessonCollections, getLessonProgress, getLessons, runLessonCode, setLessonPublication, saveLessonCollection, saveLessonRecord, submitLessonCode, uploadLessonAttachment, type LessonRequester,
} from "../../entities/lesson/api/lesson-material-repository";
import { listLessonTutoringStudents, openLessonCodeWorkspace, listLessonCodeEvents, issueLessonTutoringTicket } from "../../entities/lesson/api/lesson-tutoring-repository";
import { downloadLessonAttachment, loadLessonMedia } from "../../entities/lesson/api/lesson-media-repository";
import { isApiError } from "../../shared/api/api-error";
import { moveLessonPage, type MoveLessonPage, deleteExternalLesson, deleteLessonChapter, deleteLessonCollection, type DeleteLessonChapterInput, type DeleteLessonCollectionInput } from "../../entities/lesson/api/lesson-management-repository";
import { useAsyncCommand } from "./async-command";

export type LessonAccess = { isStudent: boolean; requester: LessonRequester | null; scopeKey: string | null; canEdit: boolean };
const asError = (cause: unknown, fallback: string) => cause instanceof Error ? cause : new Error(fallback);

export function useLessonState(access: LessonAccess, courses: CourseDefinition[], onCollectionDeleted: () => void) {
  const { requester, scopeKey, canEdit } = access;
  const draftStore = useLessonDraftStore(scopeKey);
  const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});
  const updateAnswerDraft = useCallback((key: string, value: string | null) => setAnswerDrafts(current => { const next = { ...current }; if (value === null) delete next[key]; else next[key] = value; return next; }), []);
  useEffect(() => { setAnswerDrafts({}); }, [access.scopeKey]);
  const [lessonRows, setLessonRows] = useState<Lesson[]>([]);
  const [collections, setCollections] = useState<LessonCollection[]>([]);
  const [isLoading, setIsLoading] = useState(Boolean(requester));
  const [error, setError] = useState<Error | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const generationRef = useRef(0);
  const courseNames = useMemo(() => new Map(courses.map((course) => [course.id, course.name])), [courses]);
  const courseNamesRef = useRef(courseNames);
  courseNamesRef.current = courseNames;
  const nameCourses = useCallback(<T extends Lesson | LessonCollection>(rows: T[]) => rows.map((row) => ({
    ...row,
    course: row.courseId ? courseNames.get(row.courseId) ?? row.course : row.course,
  })), [courseNames]);
  const nameCoursesFromRef = useCallback(<T extends Lesson | LessonCollection>(rows: T[]) => rows.map((row) => ({
    ...row,
    course: row.courseId ? courseNamesRef.current.get(row.courseId) ?? row.course : row.course,
  })), []);
  const retry = useCallback(() => setRetryKey((value) => value + 1), []);

  const reload = useCallback(async (signal?: AbortSignal) => {
    if (!requester) return;
    const generation = generationRef.current;
    const [nextLessons, nextCollections] = await Promise.all([getLessons(requester, signal), getLessonCollections(requester, signal)]);
    if (generation !== generationRef.current) return;
    setLessonRows(nameCourses(nextLessons));
    setCollections(nameCourses(nextCollections));
    setError(null);
  }, [nameCourses, requester]);

  useEffect(() => {
    const generation = ++generationRef.current;
    if (!requester || !scopeKey) {
      setLessonRows([]);
      setCollections([]);
      setIsLoading(false);
      setError(null);
      return;
    }
    const controller = new AbortController();
    setLessonRows([]);
    setCollections([]);
    setIsLoading(true);
    setError(null);
    Promise.all([getLessons(requester, controller.signal), getLessonCollections(requester, controller.signal)])
      .then(([nextLessons, nextCollections]) => {
        if (controller.signal.aborted || generationRef.current !== generation) return;
        setLessonRows(nameCoursesFromRef(nextLessons));
        setCollections(nameCoursesFromRef(nextCollections));
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted || (isApiError(cause) && cause.kind === "aborted")) return;
        if (generationRef.current === generation) setError(asError(cause, "교안/자료를 불러오지 못했습니다."));
      })
      .finally(() => { if (!controller.signal.aborted && generationRef.current === generation) setIsLoading(false); });
    return () => controller.abort();
  }, [nameCoursesFromRef, requester, retryKey, scopeKey]);

  useEffect(() => {
    setLessonRows((current) => nameCourses(current));
    setCollections((current) => nameCourses(current));
  }, [nameCourses]);

  const saveLesson = useAsyncCommand(async (lesson: Lesson) => {
    if (!requester) {
      throw new Error("교안 API에 연결된 계정에서만 교안을 저장할 수 있습니다.");
    }
    if (!canEdit) throw new Error("교안을 수정할 권한이 없습니다.");
    try {
      const generation = generationRef.current;
      const saved = nameCourses([await saveLessonRecord(requester, lesson)])[0];
      if (generation === generationRef.current) setLessonRows((current) => [...current.filter((item) => item.id !== lesson.id && item.id !== saved.id), saved]);
      return saved;
    } catch (cause) {
      if (isApiError(cause) && cause.status === 409) await reload().catch(() => undefined);
      throw cause;
    }
  });

  const saveDraft = useAsyncCommand(async (input: SaveLessonDraft) => {
    if (!requester || !canEdit) throw new Error("교안을 수정할 권한이 없습니다.");
    const generation = generationRef.current;
    const saved = nameCourses([await saveLessonDraft(requester, input)])[0];
    if (generation === generationRef.current) setLessonRows(current => current.map(item => item.id === saved.id ? saved : item));
    return saved;
  });

  const loadSavedLesson = async (lessonId: string) => {
    if (!requester || !canEdit) throw new Error("교안을 수정할 권한이 없습니다.");
    const generation = generationRef.current;
    const saved = nameCourses([await readSavedLesson(requester, lessonId)])[0];
    if (generation !== generationRef.current) throw new Error("로그인 상태가 변경되었습니다. 다시 로그인해 주세요.");
    setLessonRows(current => current.map(item => item.id === saved.id ? saved : item));
    return saved;
  };

  const movePage = useAsyncCommand(async (input: MoveLessonPage) => {
    if (!requester || !canEdit) throw new Error("페이지를 이동할 권한이 없습니다.");
    const generation = generationRef.current;
    try {
      await moveLessonPage(requester, input);
    } catch (cause) {
      if (isApiError(cause) && cause.status === 409 && generation === generationRef.current) await reload();
      throw cause;
    }
    if (generation === generationRef.current) await reload();
  });

  const saveCollection = useAsyncCommand(async (collection: LessonCollection) => {
    if (!requester) throw new Error("교안 API에 연결된 계정에서만 교안을 저장할 수 있습니다.");
    if (!canEdit) throw new Error("교안을 수정할 권한이 없습니다.");
    try {
      const saved = nameCourses([await saveLessonCollection(requester, collection)])[0];
      setCollections((current) => [...current.filter((item) => item.id !== collection.id && item.id !== saved.id), saved]);
      return saved;
    } catch (cause) {
      if (isApiError(cause) && cause.status === 409) await reload().catch(() => undefined);
      throw cause;
    }
  });

  const setPublication = useAsyncCommand(async (input: { collectionId: string; published: boolean; allStudents?: boolean; version: number }) => {
    if (!requester || !canEdit) throw new Error("교안을 수정할 권한이 없습니다.");
    try {
      const saved = nameCourses([await setLessonPublication(requester, input)])[0];
      setCollections(current => current.map(item => item.id === saved.id ? saved : item));
      return saved;
    } catch (cause) {
      if (isApiError(cause) && cause.status === 409) await reload().catch(() => undefined);
      throw cause;
    }
  });

  const deleteExternal = useAsyncCommand(async (lesson: Lesson) => {
    if (!requester || !canEdit) throw new Error("교안을 수정할 권한이 없습니다.");
    if (lesson.kind !== "external" || lesson.version === undefined || collections.some(item => item.lessonIds.includes(lesson.id))) {
      throw new Error("삭제할 외부 교안을 다시 선택해 주세요.");
    }
    const generation = generationRef.current;
    try {
      await deleteExternalLesson(requester, { lessonId: lesson.id, version: lesson.version });
      if (generation === generationRef.current) setLessonRows(current => current.filter(item => item.id !== lesson.id));
    } catch (cause) {
      if (isApiError(cause) && cause.status === 409) await reload().catch(() => undefined);
      throw cause;
    }
  });

  const deleteChapter = useAsyncCommand(async (input: DeleteLessonChapterInput) => {
    if (!requester || !canEdit) throw new Error("교안을 수정할 권한이 없습니다.");
    try {
      const saved = nameCourses([await deleteLessonChapter(requester, input)])[0];
      setCollections(current => current.map(item => item.id === saved.id ? saved : item));
      setLessonRows(current => current.filter(item => item.id !== input.lessonId));
    } catch (cause) {
      if (isApiError(cause) && cause.status === 409) await reload().catch(() => undefined);
      throw cause;
    }
  });

  const deleteCollection = useAsyncCommand(async (input: DeleteLessonCollectionInput) => {
    if (!requester || !canEdit) throw new Error("교안을 수정할 권한이 없습니다.");
    const collection = collections.find(item => item.id === input.collectionId);
    if (!collection) throw new Error("삭제할 교안을 다시 선택해 주세요.");
    if (collection.lessonIds.length && collection.published !== false) throw new Error("교안을 비공개로 전환한 뒤 삭제해 주세요.");
    try {
      await deleteLessonCollection(requester, input);
      setCollections(current => current.filter(item => item.id !== input.collectionId));
      setLessonRows(current => current.filter(item => !collection.lessonIds.includes(item.id)));
      onCollectionDeleted();
    } catch (cause) {
      if (isApiError(cause) && cause.status === 409) await reload().catch(() => undefined);
      throw cause;
    }
  });

  const addChapter = useAsyncCommand(async ({ lesson, collectionId }: { lesson: Lesson; collectionId: string }) => {
    if (!requester) throw new Error("교안 API에 연결된 계정에서만 챕터를 추가할 수 있습니다.");
    if (!canEdit) throw new Error("교안 챕터를 추가할 권한이 없습니다.");
    const collection = collections.find((item) => item.id === collectionId);
    if (!collection || collection.version === undefined) throw new Error("최신 교안 정보를 다시 불러온 뒤 시도해 주세요.");
    try {
      const saved = await addLessonCollectionChapter(requester, { collectionId, version: collection.version, lesson });
      const savedLesson = nameCourses([saved.lesson])[0];
      const savedCollection = nameCourses([saved.collection])[0];
      setLessonRows((current) => [...current.filter((item) => item.id !== savedLesson.id), savedLesson]);
      setCollections((current) => current.map((item) => item.id === collectionId ? savedCollection : item));
      return savedLesson;
    } catch (cause) {
      if (isApiError(cause) && cause.status === 409) await reload().catch(() => undefined);
      throw cause;
    }
  });

  const uploadAttachment = useAsyncCommand(async ({ file, onProgress, signal }: { file: File; onProgress?: (percent: number) => void; signal?: AbortSignal }) => {
    if (!requester) throw new Error("교안 API에 연결된 계정에서만 파일을 올릴 수 있습니다.");
    if (!canEdit) throw new Error("교안 첨부 파일을 올릴 권한이 없습니다.");
    return uploadLessonAttachment(requester, file, { onProgress, signal });
  });

  const executeCode = useAsyncCommand(async (input: LessonCodeRunInput) => {
    if (!requester) throw new Error("로그인한 학생만 교안 코드를 실행할 수 있습니다.");
    return runLessonCode(requester, input);
  });

  const loadProgressSummary = useCallback((signal: AbortSignal) => {
    if (!requester) throw new Error("로그인한 학생만 진도를 조회할 수 있습니다.");
    return getProgressSummary(requester, signal);
  }, [requester]);

  const loadProgress = useAsyncCommand(async (lessonId: string) => {
    if (!requester) throw new Error("로그인한 학생만 교안 진도를 확인할 수 있습니다.");
    return getLessonProgress(requester, lessonId);
  });

  const submitCode = useAsyncCommand(async (input: LessonCodeSubmissionInput) => {
    if (!requester) throw new Error("로그인한 학생만 교안 답안을 제출할 수 있습니다.");
    return submitLessonCode(requester, input);
  });

  const completeUnit = useAsyncCommand(async ({ lessonId, unitId }: { lessonId: string; unitId: string }) => {
    if (!requester) throw new Error("로그인한 학생만 교안 진도를 저장할 수 있습니다.");
    return completeLessonUnit(requester, lessonId, unitId);
  });

  const issueCodeSession = useAsyncCommand(async (input: LessonCodeSessionInput) => {
    if (!requester) throw new Error("로그인이 필요합니다.");
    return issueLessonCodeSession(requester, input);
  });
  const issueTutoringTicket = useAsyncCommand(async (sessionId: string) => {
    if (!requester) throw new Error("튜터링 세션에 연결하려면 로그인해 주세요.");
    return issueLessonTutoringTicket(requester, sessionId);
  });

  const openWorkspace = useAsyncCommand(async (input: { studentId?: string; lessonId: string; unitId: string; blockId: string; initialState: string }) => {
    if (!requester) throw new Error("코드를 불러오려면 로그인해 주세요.");
    return openLessonCodeWorkspace(requester, input);
  });
  const loadCodeEvents = useAsyncCommand(async ({ sessionId, afterRevision }: { sessionId: string; afterRevision: number }) => {
    if (!requester) throw new Error("코드를 불러오려면 로그인해 주세요.");
    return listLessonCodeEvents(requester, sessionId, afterRevision);
  });

  const loadTutoringStudents = useCallback((lessonId: string, signal: AbortSignal) => {
    if (!requester) return Promise.reject(new Error("로그인이 필요합니다."));
    return listLessonTutoringStudents(requester, lessonId, signal);
  }, [requester]);

  const loadMedia = useCallback((uploadId: string, signal: AbortSignal) => {
    if (!requester) return Promise.reject(new Error("자료를 보려면 로그인해 주세요."));
    return loadLessonMedia(requester, uploadId, signal);
  }, [requester]);

  const downloadAttachment = useCallback((uploadId: string, signal: AbortSignal) => {
    if (!requester || !canEdit) return Promise.reject(new Error("교안을 다운로드할 권한이 없습니다."));
    return downloadLessonAttachment(requester, uploadId, signal);
  }, [requester, canEdit]);

  const learning = useMemo<LessonLearningAccess>(() => {
    const connected = () => { if (!requester) throw new Error("로그인이 필요합니다."); return requester; };
    return {
      submit: input => submitLessonAnswer(connected(), input),
      activity: access.isStudent && scopeKey ? input => recordLessonActivity(connected(), input) : undefined,
      visit: input => visitLessonPage(connected(), input),
      studentDetail: (id, studentId, signal) => { if (!canEdit) throw new Error("학습 현황을 볼 권한이 없습니다."); return getLessonLearning(connected(), id, studentId, signal); },
      summary: (input, signal) => { if (!canEdit) throw new Error("학습 현황을 볼 권한이 없습니다."); return getLessonLearningSummary(connected(), input, signal); },
      reviewQueue: (input, signal) => { if (!canEdit) throw new Error("검토 대기 답안을 볼 권한이 없습니다."); return getLessonReviewQueue(connected(), input, signal); },
      review: input => { if (!canEdit) throw new Error("답안을 확인할 권한이 없습니다."); return reviewLessonAnswer(connected(), input); },
    };
  }, [requester, canEdit, access.isStudent, scopeKey]);
  const library = useMemo<LessonLibraryAccess>(() => {
    const connected = () => { if (!requester) throw new Error("로그인이 필요합니다."); return requester; };
    return {
      summary: (input, signal) => getLessonLibrarySummary(connected(), input, signal),
      // 검토 대기 큐(오래된 제출 순)의 첫 답안 교안입니다. 학습 현황과 같은 repository 함수를 씁니다.
      oldestPendingReview: async signal => {
        const first = (await getLessonReviewQueue(connected(), { collectionId: null, classId: "", page: 0, size: 1 }, signal)).content[0];
        return first ? { collectionId: first.collectionId } : null;
      },
    };
  }, [requester]);
  const myLearning = useCallback<LoadMyLearning>(signal => { if (!requester) throw new Error("로그인이 필요합니다."); return getMyLearning(requester, signal); }, [requester]);
  const studioFor = useCallback((id: string) => requester ? classroomStudio(requester, id) : null, [requester]);
  return { loadTutoringStudents, loadProgressSummary, studioFor, canEditStudio: canEdit, draftStore, loadSavedLesson, answerDrafts, updateAnswerDraft, learning, library, myLearning, loadMedia, downloadAttachment, query: { data: { lessonRows, collections }, isLoading, error, retry }, commands: { issueCodeSession, movePage, saveDraft, deleteExternal, deleteChapter, deleteCollection, saveLesson, saveCollection, setPublication, addChapter, uploadAttachment, executeCode, loadProgress, submitCode, completeUnit, openWorkspace, loadCodeEvents, issueTutoringTicket } };
}
