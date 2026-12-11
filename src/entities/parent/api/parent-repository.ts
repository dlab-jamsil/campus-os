import type { ApiClient } from "../../../shared/api/api-client";
import { parseParentAttendance, parseParentCurriculum, parseParentMakeup, parseParentPage, parseParentReport, parseParentReportPlan, parseParentSchedule, parseParentSummary, parseParentWork } from "./parent-parser";

const read = async <T>(client: ApiClient, path: string, parser: (v: unknown) => T, signal?: AbortSignal) => parser((await client.request(path, { signal })).data);
export const getParentSummary = (client: ApiClient, signal?: AbortSignal) => read(client, "/v1/parent/summary", parseParentSummary, signal);
export const getParentCurriculum = (client: ApiClient, signal?: AbortSignal) => read(client, "/v1/parent/curriculum", parseParentCurriculum, signal);
const pagePath = (path: string, page: number) => `/v1/parent/${path}?page=${page}&size=20`;
export const getParentReports = (client: ApiClient, page: number, signal?: AbortSignal) => read(client, pagePath("reports", page), v => parseParentPage(v, parseParentReport), signal);
export const getParentReportPlans = (client: ApiClient, page: number, signal?: AbortSignal) => read(client, pagePath("report-plans", page), v => parseParentPage(v, parseParentReportPlan), signal);
export const getParentAttendance = (client: ApiClient, page: number, signal?: AbortSignal) => read(client, pagePath("attendance", page), v => parseParentPage(v, parseParentAttendance), signal);
export const getParentMakeups = (client: ApiClient, page: number, signal?: AbortSignal) => read(client, pagePath("makeups", page), v => parseParentPage(v, parseParentMakeup), signal);
export const getParentWorks = (client: ApiClient, page: number, signal?: AbortSignal) => read(client, pagePath("works", page), v => parseParentPage(v, parseParentWork), signal);
export const getParentSchedule = (client: ApiClient, page: number, signal?: AbortSignal) => read(client, pagePath("schedule", page), v => parseParentPage(v, parseParentSchedule), signal);
