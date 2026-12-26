import { useMemo } from "react";
import { getAcademicClasses, type AuthenticatedRequester } from "../../entities/schedule/api/schedule-repository";
import { createBatchDrafts, getReportProgress, getReviewPolicy, saveReviewPolicy } from "../../entities/portal-report/review-api";
import type { ReportReviewAccess } from "../../entities/portal-report/review-models";

/** 리포트 작성 현황·반 단위 초안·유형별 검토 설정. 서버가 담당 반·FEEDBACK_WRITE·관리자 권한을 다시 확인한다. */
export function useReportReviewState(requester: AuthenticatedRequester | null): ReportReviewAccess {
  return useMemo(() => {
    const authorized = () => { if (!requester) throw new Error("리포트에 접근할 권한이 없습니다."); return requester; };
    return {
      classes: (semesterId, signal) => getAcademicClasses(authorized(), semesterId, signal),
      progress: query => getReportProgress(authorized(), query),
      batchDrafts: input => createBatchDrafts(authorized(), input),
      policy: () => getReviewPolicy(authorized()),
      savePolicy: (version, phases) => saveReviewPolicy(authorized(), version, phases),
    };
  }, [requester]);
}
