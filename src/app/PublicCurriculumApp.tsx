import { useCallback } from "react";
import { useParams } from "react-router-dom";
import { getPublishedCurriculum } from "../entities/curriculum/api/curriculum-repository";
import { PublicCurriculumPage } from "../pages/curriculum/PublicCurriculumPage";
import { apiClient } from "../shared/api/api-config";
import { isApiError } from "../shared/api/api-error";
import { useCurriculumQuery } from "./state/useCurriculumQuery";

/** Anonymous entry: never mounts session restoration or authenticated LMS stores. */
export function PublicCurriculumApp() {
  const { campusId = "" } = useParams();
  const valid = /^[1-9]\d*$/.test(campusId) && Number.isSafeInteger(Number(campusId));
  const query = useCurriculumQuery(valid ? campusId : null, useCallback(async (signal: AbortSignal) => {
    try { return await getPublishedCurriculum(apiClient, campusId, signal); }
    catch (cause) { if (isApiError(cause) && cause.status === 404) return null; throw cause; }
  }, [campusId]));
  return <PublicCurriculumPage board={query.data} isLoading={query.isLoading} error={valid ? query.error : new Error("커리큘럼 주소를 확인해 주세요.")} onRetry={valid ? query.retry : undefined} />;
}
