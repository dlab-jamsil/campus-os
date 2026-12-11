import type { LevelUpCondition, LevelUpInput, PlacementSummaryFilter } from "../../entities/curriculum/level-up";
import { getLevelUpConditions, saveLevelUpCondition, deleteLevelUpCondition, getPlacementSummary } from "../../entities/curriculum/api/level-up-repository";
import { useCallback, useEffect, useRef } from "react";
import type { AuthenticatedRequester } from "../../entities/schedule/api/schedule-repository";
import type { CurriculumBatchInput, CurriculumDraft, CurriculumPlacementInput, CurriculumSaveInput } from "../../entities/curriculum/models";
import { getCurriculumDraft, getCurriculumHistory, getCurriculumPlacement, getCurriculumTimetable, getPublishedCurriculum, publishCurriculum, saveCurriculumBatch, saveCurriculumDraft, saveCurriculumPlacement } from "../../entities/curriculum/api/curriculum-repository";
import { getContests } from "../../entities/contest/contest-repository";
import { getStudentAssessmentAssignments } from "../../entities/testing/api/assessment-repository";
import { isApiError } from "../../shared/api/api-error";
import { useAsyncCommand } from "./async-command";
import { useCurriculumQuery } from "./useCurriculumQuery";

export type CurriculumBoardAccess = {
  requester: AuthenticatedRequester; scopeKey: string; campusId: string;
  canEdit: boolean; canPlace: boolean; ownStudentId: string | null;
};

export function useCurriculumBoardState(access: CurriculumBoardAccess | null) {
  const r = access?.requester; const scope = access?.scopeKey ?? null;
  const campusId = access?.campusId; const ownStudentId = access?.ownStudentId;
  const canEdit = access?.canEdit ?? false; const canPlace = access?.canPlace ?? false;
  const current = useRef(scope); current.current = scope;
  const controllers = useRef(new Set<AbortController>());
  useEffect(() => () => { controllers.current.forEach(c => c.abort()); controllers.current.clear(); }, [scope]);
  const draftQuery = useCurriculumQuery(canEdit ? scope : null, useCallback((signal: AbortSignal) => getCurriculumDraft(r!, signal), [r]));
  const publishedQuery = useCurriculumQuery(scope, useCallback(async (signal: AbortSignal) => {
    try { return await getPublishedCurriculum(r!, campusId!, signal); }
    catch (cause) { if (isApiError(cause) && cause.status === 404) return null; throw cause; }
  }, [r, campusId]));
  const timetableQuery = useCurriculumQuery(scope, useCallback(async (signal: AbortSignal) => {
    try { return await getCurriculumTimetable(r!, signal); }
    catch (cause) { if (isApiError(cause) && cause.status === 404) return []; throw cause; }
  }, [r]));
  const historyQuery = useCurriculumQuery(canEdit ? scope : null, useCallback((signal: AbortSignal) => getCurriculumHistory(r!, signal), [r]));
  const contestsQuery = useCurriculumQuery(canEdit ? scope : null, useCallback((signal: AbortSignal) => getContests(r!, signal), [r]));
  const placementQuery = useCurriculumQuery(scope && ownStudentId ? `${scope}:${ownStudentId}` : null, useCallback((signal: AbortSignal) => getCurriculumPlacement(r!, ownStudentId!, signal), [r, ownStudentId]));

  const conditionsQuery = useCurriculumQuery(canEdit ? scope : null, useCallback((signal: AbortSignal) => getLevelUpConditions(r!, signal), [r]));
  const run = async <T,>(allowed: boolean, action: (requester: AuthenticatedRequester, signal: AbortSignal) => Promise<T>) => {
    if (!r || !scope || !allowed || current.current !== scope) throw new Error("이 작업을 할 권한이 없습니다.");
    const controller = new AbortController(); controllers.current.add(controller);
    try {
      const result = await action(r, controller.signal);
      if (controller.signal.aborted || current.current !== scope) throw new Error("계정이 변경되었습니다. 다시 확인해 주세요.");
      return result;
    } finally { controllers.current.delete(controller); }
  };
  const saveCondition = useAsyncCommand(async (input: LevelUpInput & { version?: number }) => {
    const result = await run(canEdit, (requester, signal) => saveLevelUpCondition(requester, input, signal));
    conditionsQuery.retry(); placementQuery.retry(); return result;
  });
  const deleteCondition = useAsyncCommand(async (input: Pick<LevelUpCondition, "nodeId" | "version">) => {
    await run(canEdit, (requester, signal) => deleteLevelUpCondition(requester, input, signal));
    conditionsQuery.retry(); placementQuery.retry();
  });
  const loadPlacementSummary = useCallback(async (filter: PlacementSummaryFilter, signal?: AbortSignal) => {
    if (!r || !scope || current.current !== scope || !canPlace) throw new Error("학생 배치 요약을 조회할 권한이 없습니다.");
    const result = await getPlacementSummary(r, filter, signal);
    if (current.current !== scope) throw new Error("계정이 변경되었습니다.");
    return result;
  }, [r, scope, canPlace]);
  const save = useAsyncCommand(async (input: CurriculumSaveInput) => {
    const saved = await run(canEdit, (requester, signal) => saveCurriculumDraft(requester, input, signal));
    draftQuery.apply(saved); historyQuery.retry(); return saved;
  });
  const publish = useAsyncCommand(async (input: Pick<CurriculumDraft, "revision" | "publishedRevision">) => {
    const saved = await run(canEdit, (requester, signal) => publishCurriculum(requester, input, signal));
    draftQuery.apply(saved); publishedQuery.retry(); timetableQuery.retry(); historyQuery.retry(); return saved;
  });
  const place = useAsyncCommand(async (input: { studentId: string; placement: CurriculumPlacementInput }) => run(canPlace, (requester, signal) => saveCurriculumPlacement(requester, input.studentId, input.placement, signal)));
  const batch = useAsyncCommand(async (input: CurriculumBatchInput) => run(canPlace, (requester, signal) => saveCurriculumBatch(requester, input, signal)));
  const loadPlacement = useCallback(async (studentId: string, signal?: AbortSignal) => {
    if (!r || !scope || current.current !== scope || (!canPlace && studentId !== ownStudentId)) throw new Error("학생 위치를 조회할 권한이 없습니다.");
    const result = await getCurriculumPlacement(r, studentId, signal);
    if (current.current !== scope) throw new Error("계정이 변경되었습니다.");
    return result;
  }, [r, scope, canPlace, ownStudentId]);
  const loadAssessments = useCallback(async (studentId: string, signal?: AbortSignal) => {
    if (!r || !scope || current.current !== scope || !canPlace) throw new Error("학생 진단 기록을 조회할 권한이 없습니다.");
    return getStudentAssessmentAssignments(r, studentId, signal);
  }, [r, scope, canPlace]);
  return { conditionsQuery, loadPlacementSummary, scopeKey: scope, canEdit, canPlace, draftQuery, publishedQuery, timetableQuery, historyQuery, contestsQuery, placementQuery, loadPlacement, loadAssessments, commands: { saveCondition, deleteCondition, save, publish, place, batch } };
}

export type CurriculumBoardState = ReturnType<typeof useCurriculumBoardState>;
