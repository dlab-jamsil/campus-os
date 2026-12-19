import { useCallback, useEffect, useRef, useState } from "react";
import type { CourseDefinition, LearningProgram, RoadmapGroup } from "../../entities/models";
import type { LearningProgress } from "../../entities/course/api/course-roadmap-mapper";
import {
  deactivateCourse, deleteProgram, deleteStage, deleteTrack, getCourses, getPrograms, getStudentProgress,
  reorderPrograms, reorderStages, reorderTracks, saveCourse, saveProgram, saveStage, saveTrack,
  updateStudentProgress, type CourseInput, type CourseRequester, type ProgramInput, type StageInput, type TrackInput,
} from "../../entities/course/api/course-roadmap-repository";
import { isApiError } from "../../shared/api/api-error";
import { useDefaultLearningProgramState } from "./useDefaultLearningProgramState";
import { useAsyncCommand } from "./async-command";

export type ReorderRoadmapInput = { type: "program"; index: number; direction: -1 | 1 } | { type: "track"; programId: string; index: number; direction: -1 | 1 } | { type: "node"; programId: string; groupId: string; stageId: string; direction: -1 | 1 };
export type CurriculumAccess = { scopeKey: string | null; includeInactive: boolean; canEdit: boolean; canReadPrograms: boolean; progressStudentId: string | null; canUpdateProgress: boolean };
type ProgressScope = { requester: CourseRequester | null; sessionKey: string | null; studentId: string | null; generation: number };

const serverMessage = (cause: unknown) => {
  if (!isApiError(cause)) return cause instanceof Error ? cause : new Error("요청을 처리하지 못했습니다.");
  const details = cause.details;
  const detailMessage = details && typeof details === "object" && "message" in details && typeof details.message === "string" ? details.message : null;
  if (cause.status === 409) return new Error(detailMessage ?? "다른 변경이 먼저 저장되었습니다. 최신 내용을 다시 확인해 주세요.");
  if (cause.status === 404) return new Error(detailMessage ?? "대상이 삭제되었거나 더 이상 존재하지 않습니다.");
  return new Error(detailMessage ?? cause.message);
};

export function useCurriculumState(requester: CourseRequester | null, access: CurriculumAccess) {
  const [courses, setCourses] = useState<CourseDefinition[]>([]);
  const [programs, setPrograms] = useState<LearningProgram[]>([]);
  const [selectedProgramId, setSelectedProgramIdState] = useState<string | null>(null);
  const [selectedCourseId, setSelectedCourseIdState] = useState<string | null>(null);
  const [progress, setProgress] = useState<LearningProgress | null>(null);
  const [courseLoading, setCourseLoading] = useState(false);
  const [roadmapLoading, setRoadmapLoading] = useState(false);
  const [progressLoading, setProgressLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [progressError, setProgressError] = useState<Error | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const selectionRef = useRef(selectedCourseId);
  const selectedProgramRef = useRef(selectedProgramId);
  const requesterRef = useRef(requester);
  const progressScopeRef = useRef<ProgressScope>({ requester, sessionKey: access.scopeKey, studentId: access.progressStudentId, generation: 0 });
  const renderedProgressScope = progressScopeRef.current;
  if (renderedProgressScope.requester !== requester || renderedProgressScope.sessionKey !== access.scopeKey || renderedProgressScope.studentId !== access.progressStudentId) {
    progressScopeRef.current = { requester, sessionKey: access.scopeKey, studentId: access.progressStudentId, generation: renderedProgressScope.generation + 1 };
  }
  selectionRef.current = selectedCourseId;
  selectedProgramRef.current = selectedProgramId;
  requesterRef.current = requester;
  const isCurrentProgressScope = useCallback((scope: ProgressScope) => {
    const current = progressScopeRef.current;
    return current.generation === scope.generation && current.requester === scope.requester && current.sessionKey === scope.sessionKey && current.studentId === scope.studentId;
  }, []);

  const setSelectedCourseId = useCallback((id: string) => { setSelectedCourseIdState(id); setError(null); setProgressError(null); }, []);
  const setSelectedProgramId = useCallback((id: string) => { setSelectedProgramIdState(id); setError(null); }, []);
  const retry = useCallback(() => { setRetryKey((key) => key + 1); setWarning(null); }, []);
  const applyCourses = useCallback((latest: CourseDefinition[]) => {
    setCourses(latest);
    const current = selectionRef.current;
    if (!current || !latest.some((course) => course.id === current && course.status !== "보관됨")) {
      setSelectedCourseIdState(latest.find((course) => course.status !== "보관됨")?.id ?? null);
    }
  }, []);
  const reloadCourses = useCallback(async () => {
    if (!requester) return [];
    const latest = await getCourses(requester, access.includeInactive);
    if (requesterRef.current === requester) applyCourses(latest);
    return latest;
  }, [access.includeInactive, applyCourses, requester]);
  const reloadRoadmap = useCallback(async () => {
    if (!requester || !access.canReadPrograms) { setPrograms([]); return []; }
    const latest = await getPrograms(requester);
    if (requesterRef.current === requester) {
      setPrograms(latest);
      const current = selectedProgramRef.current;
      if (!current || !latest.some((program) => program.id === current)) setSelectedProgramIdState(latest[0]?.id ?? null);
    }
    return latest;
  }, [access.canReadPrograms, requester]);
  const reloadProgress = useCallback(async (expectedScope?: ProgressScope) => {
    const scope = expectedScope ?? progressScopeRef.current;
    if (!scope.requester || !scope.studentId) { if (isCurrentProgressScope(scope)) setProgress(null); return null; }
    const latest = await getStudentProgress(scope.requester, scope.studentId);
    if (isCurrentProgressScope(scope)) setProgress(latest);
    return latest;
  }, [isCurrentProgressScope]);
  const refreshAfterWrite = useCallback(async (label: string, ...refreshes: Array<() => Promise<unknown>>) => {
    const results = await Promise.allSettled(refreshes.map((refresh) => refresh()));
    if (results.some((result) => result.status === "rejected")) setWarning(`${label}은 저장되었습니다. 최신 목록을 다시 불러와 확인해 주세요.`);
  }, []);

  useEffect(() => {
    if (!requester) { setCourses([]); setPrograms([]); setSelectedCourseIdState(null); setSelectedProgramIdState(null); setProgress(null); setError(null); return; }
    const controller = new AbortController(); setCourseLoading(true); setError(null);
    getCourses(requester, access.includeInactive, controller.signal)
      .then((latest) => { if (!controller.signal.aborted) applyCourses(latest); })
      .catch((cause: unknown) => { if (!(isApiError(cause) && cause.kind === "aborted") && !controller.signal.aborted) setError(serverMessage(cause)); })
      .finally(() => { if (!controller.signal.aborted) setCourseLoading(false); });
    return () => controller.abort();
  }, [access.includeInactive, applyCourses, requester, retryKey]);

  useEffect(() => {
    if (!requester || !access.canReadPrograms) { setPrograms([]); setRoadmapLoading(false); return; }
    const controller = new AbortController(); setRoadmapLoading(true); setError(null); setPrograms([]);
    getPrograms(requester, controller.signal)
      .then((latest) => { if (!controller.signal.aborted) { setPrograms(latest); setSelectedProgramIdState((current) => current && latest.some((program) => program.id === current) ? current : latest[0]?.id ?? null); } })
      .catch((cause: unknown) => { if (!(isApiError(cause) && cause.kind === "aborted") && !controller.signal.aborted) setError(serverMessage(cause)); })
      .finally(() => { if (!controller.signal.aborted) setRoadmapLoading(false); });
    return () => controller.abort();
  }, [access.canReadPrograms, requester, retryKey]);


  useEffect(() => {
    const scope = progressScopeRef.current;
    if (!scope.requester || !scope.studentId) { setProgress(null); setProgressError(null); setProgressLoading(false); return; }
    const controller = new AbortController(); setProgressLoading(true); setProgressError(null); setProgress(null);
    getStudentProgress(scope.requester, scope.studentId, controller.signal)
      .then((latest) => { if (!controller.signal.aborted && isCurrentProgressScope(scope)) setProgress(latest); })
      .catch((cause: unknown) => { if (!(isApiError(cause) && cause.kind === "aborted") && !controller.signal.aborted && isCurrentProgressScope(scope)) setProgressError(serverMessage(cause)); })
      .finally(() => { if (!controller.signal.aborted && isCurrentProgressScope(scope)) setProgressLoading(false); });
    return () => controller.abort();
  }, [access.progressStudentId, access.scopeKey, isCurrentProgressScope, requester, retryKey]);

  const recover = async <T,>(action: () => Promise<T>) => {
    try { return await action(); } catch (cause) {
      if (isApiError(cause) && [403, 404, 409].includes(cause.status ?? 0)) await Promise.allSettled([reloadCourses(), reloadRoadmap(), reloadProgress()]);
      throw serverMessage(cause);
    }
  };
  const saveCourseCommand = useAsyncCommand(async (input: CourseInput) => {
    if (!requester || !access.canEdit) throw new Error("수업 편집 권한이 없습니다.");
    const saved = await recover(() => saveCourse(requester, input));
    const finalCourse = saved;
    setCourses((current) => [...current.filter((item) => item.id !== finalCourse.id), finalCourse].sort((a, b) => a.name.localeCompare(b.name, "ko")));
    if (!input.id && finalCourse.status !== "보관됨") setSelectedCourseIdState(finalCourse.id);
    await refreshAfterWrite("수업", reloadCourses);
    return finalCourse;
  });
  const deactivateCourseCommand = useAsyncCommand(async (course: CourseDefinition) => {
    if (!requester || !access.canEdit) throw new Error("수업 편집 권한이 없습니다.");
    await recover(() => deactivateCourse(requester, course));
    setCourses((current) => current.filter((item) => item.id !== course.id));
    if (selectionRef.current === course.id) setSelectedCourseIdState(null);
    await refreshAfterWrite("과정 보관", reloadCourses);
  });
  const saveProgramCommand = useAsyncCommand(async (input: ProgramInput) => {
    if (!requester || !access.canEdit) throw new Error("로드맵 편집 권한이 없습니다.");
    const saved = await recover(() => saveProgram(requester, input));
    setPrograms((current) => [...current.filter((item) => item.id !== saved.id), saved].sort((a, b) => a.order - b.order));
    if (!input.id) setSelectedProgramIdState(saved.id);
    await refreshAfterWrite("과정", reloadRoadmap);
  });
  const deleteProgramCommand = useAsyncCommand(async (program: LearningProgram) => {
    if (!requester || !access.canEdit) throw new Error("로드맵 편집 권한이 없습니다.");
    await recover(() => deleteProgram(requester, program));
    setPrograms((current) => current.filter((item) => item.id !== program.id));
    if (selectedProgramRef.current === program.id) setSelectedProgramIdState(null);
    await refreshAfterWrite("과정 삭제", reloadRoadmap);
  });
  const saveTrackCommand = useAsyncCommand(async (input: TrackInput) => {
    if (!requester || !access.canEdit) throw new Error("로드맵 편집 권한이 없습니다.");
    const saved = await recover(() => saveTrack(requester, input));
    setPrograms((current) => current.map((program) => program.id === input.programId ? { ...program, tracks: [...program.tracks.filter((item) => item.id !== saved.id), saved].sort((a, b) => a.order - b.order) } : program));
    await refreshAfterWrite("트랙", reloadRoadmap);
  });
  const deleteTrackCommand = useAsyncCommand(async ({ programId, track }: { programId: string; track: RoadmapGroup }) => {
    if (!requester || !access.canEdit) throw new Error("로드맵 편집 권한이 없습니다.");
    await recover(() => deleteTrack(requester, programId, track));
    setPrograms((current) => current.map((program) => program.id === programId ? { ...program, tracks: program.tracks.filter((item) => item.id !== track.id) } : program));
    await refreshAfterWrite("트랙 삭제", reloadRoadmap);
  });
  const saveStageCommand = useAsyncCommand(async ({ programId, trackId, input }: { programId: string; trackId: string; input: StageInput }) => {
    if (!requester || !access.canEdit) throw new Error("로드맵 편집 권한이 없습니다.");
    const saved = await recover(() => saveStage(requester, programId, trackId, input));
    const upsert = (saved: RoadmapGroup["items"][number]) => setPrograms((current) => current.map((program) => ({ ...program, tracks: program.tracks.map((track) => track.id === trackId ? { ...track, items: [...track.items.filter((item) => item.id !== saved.id), saved].sort((a, b) => a.sequence - b.sequence) } : track) })));
    upsert(saved);
    await refreshAfterWrite("단계", reloadRoadmap);
  });
  const deleteStageCommand = useAsyncCommand(async ({ programId, trackId, stage }: { programId: string; trackId: string; stage: { id: string; version: number } }) => {
    if (!requester || !access.canEdit) throw new Error("로드맵 편집 권한이 없습니다.");
    await recover(() => deleteStage(requester, programId, trackId, stage));
    setPrograms((current) => current.map((program) => ({ ...program, tracks: program.tracks.map((track) => track.id === trackId ? { ...track, items: track.items.filter((item) => item.id !== stage.id) } : track) })));
    await refreshAfterWrite("단계 삭제", reloadRoadmap);
  });
  const reorderRoadmap = useAsyncCommand(async (input: ReorderRoadmapInput) => {
    if (!requester || !access.canEdit) throw new Error("로드맵 편집 권한이 없습니다.");
    if (input.type === "program") {
      const nextIndex = input.index + input.direction; if (nextIndex < 0 || nextIndex >= programs.length) return;
      const next = [...programs]; [next[input.index], next[nextIndex]] = [next[nextIndex], next[input.index]];
      const saved = await recover(() => reorderPrograms(requester, next)); setPrograms(saved);
    } else if (input.type === "track") {
      const program = programs.find((item) => item.id === input.programId); if (!program) throw new Error("과정을 찾을 수 없습니다.");
      const nextIndex = input.index + input.direction; if (nextIndex < 0 || nextIndex >= program.tracks.length) return;
      const next = [...program.tracks]; [next[input.index], next[nextIndex]] = [next[nextIndex], next[input.index]];
      const saved = await recover(() => reorderTracks(requester, program.id, next));
      setPrograms((current) => current.map((item) => item.id === program.id ? { ...item, tracks: saved } : item));
    } else {
      const program = programs.find((item) => item.id === input.programId); const track = program?.tracks.find((item) => item.id === input.groupId); if (!track) throw new Error("트랙을 찾을 수 없습니다.");
      const index = track.items.findIndex((item) => item.id === input.stageId); const adjacent = track.items[index + input.direction]; if (index < 0 || !adjacent) return;
      const next = [...track.items]; const from = next.findIndex((item) => item.id === input.stageId); const to = next.findIndex((item) => item.id === adjacent.id); [next[from], next[to]] = [next[to], next[from]];
      const saved = await recover(() => reorderStages(requester, input.programId, track.id, next));
      setPrograms((current) => current.map((item) => ({ ...item, tracks: item.tracks.map((candidate) => candidate.id === track.id ? { ...candidate, items: saved } : candidate) })));
    }
    await refreshAfterWrite("표시 순서", reloadRoadmap);
  });
  const updateProgress = useAsyncCommand(async (stageId: string) => {
    const scope = progressScopeRef.current;
    if (!scope.requester || !access.canUpdateProgress || !scope.studentId || !progress || progress.studentId !== scope.studentId) throw new Error("학생 진도를 변경할 권한이나 최신 정보가 없습니다.");
    try {
      const saved = await updateStudentProgress(scope.requester, { studentId: scope.studentId, stageId, version: progress.version });
      if (isCurrentProgressScope(scope)) setProgress(saved);
    } catch (cause) {
      if (!isCurrentProgressScope(scope)) return;
      if (isApiError(cause) && cause.status === 409) await Promise.allSettled([reloadProgress(scope)]);
      if (!isCurrentProgressScope(scope)) return;
      throw serverMessage(cause);
    }
  });
  const defaults = useDefaultLearningProgramState(requester, access.canEdit, access.scopeKey);
  const roadmapGroups = programs.flatMap((program) => program.tracks);
  return {
    defaults,
    query: { data: { courses, programs, roadmapGroups, selectedCourseId, selectedProgramId, progress }, isLoading: courseLoading || roadmapLoading, courseLoading, roadmapLoading, error, warning, retry, setSelectedCourseId, setSelectedProgramId },
    progress: { query: { data: progress, isLoading: progressLoading, error: progressError, retry }, command: updateProgress, canUpdate: access.canUpdateProgress },
    commands: { saveCourse: saveCourseCommand, deactivateCourse: deactivateCourseCommand, saveProgram: saveProgramCommand, deleteProgram: deleteProgramCommand, saveRoadmap: saveTrackCommand, deleteRoadmap: deleteTrackCommand, saveStage: saveStageCommand, deleteStage: deleteStageCommand, reorderRoadmap },
  };
}
