import { useCallback, useState } from "react";
import type { ApiClient } from "../../shared/api/api-client";
import { createApiClient } from "../../shared/api/api-client";
import { isApiError } from "../../shared/api/api-error";
import type { ParentPage } from "../../entities/parent/models";
import { getParentAttendance, getParentCurriculum, getParentMakeups, getParentReportPlans, getParentReports, getParentSchedule, getParentSummary, getParentWorks } from "../../entities/parent/api/parent-repository";
import { getPublishedCurriculum } from "../../entities/curriculum/api/curriculum-repository";
import { useCurriculumQuery } from "./useCurriculumQuery";

const transport = createApiClient({ baseUrl: "/api" });
const publicClient: ApiClient = { request: (path, options) => transport.request(path, { ...options, credentials: "omit", cache: "no-store", referrerPolicy: "no-referrer", redirect: "error" }) };
function useParentPage<T>(client: ApiClient, scope: string | null, load: (client: ApiClient, page: number, signal?: AbortSignal) => Promise<ParentPage<T>>) {
  const [page, setPage] = useState(0);
  const query = useCurriculumQuery(scope ? `${scope}:${page}` : null, useCallback((signal: AbortSignal) => load(client, page, signal), [client, page, load]));
  return { ...query, page, setPage };
}
/** A verified parent shell owns these read-only queries. It never mounts useLmsData or operating auth. */
export function useParentPortalData(client: ApiClient, route: string) {
  const summary = useCurriculumQuery("summary", useCallback((signal: AbortSignal) => getParentSummary(client, signal), [client]));
  const curriculum = useCurriculumQuery("curriculum", useCallback(async (signal: AbortSignal) => {
    const personal = await getParentCurriculum(client, signal);
    try { return { ...personal, board: await getPublishedCurriculum(publicClient, personal.campusId, signal) }; }
    catch (cause) { if (isApiError(cause) && cause.status === 404) return { ...personal, board: null }; throw cause; }
  }, [client]));
  const home = route === "home", schedule = route === "schedule", reports = route === "reports";
  return { summary, curriculum,
    attendance: useParentPage(client, home ? "attendance" : null, getParentAttendance),
    makeups: useParentPage(client, home || schedule ? "makeups" : null, getParentMakeups),
    reports: useParentPage(client, reports ? "reports" : null, getParentReports),
    plans: useParentPage(client, reports ? "plans" : null, getParentReportPlans),
    works: useParentPage(client, route === "works" ? "works" : null, getParentWorks),
    schedule: useParentPage(client, schedule ? "schedule" : null, getParentSchedule),
  };
}
