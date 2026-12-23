import { useCallback, useEffect, useRef, useState } from "react";
import { getCourses } from "../../entities/course/api/course-roadmap-repository";
import type { CourseDefinition } from "../../entities/models";
import {
  createReportTemplate,
  getReportTemplate,
  getReportTemplateBindings,
  listReportTemplates,
  publishReportTemplate,
  replaceReportTemplateBindings,
  saveReportTemplateDraft,
  type CreateReportTemplateInput,
  type PublishReportTemplateInput,
  type ReportTemplateRequester,
  type SaveReportTemplateDraftInput,
} from "../../entities/report-template/api/report-template-repository";
import { revisionWithObjectParticle } from "../../entities/report-template/config";
import type { ReportTemplateBindings, ReportTemplateDetail, ReportTemplateSummary } from "../../entities/report-template/models";
import { isApiError } from "../../shared/api/api-error";
import { useAsyncCommand } from "./async-command";

export type ReportTemplateCourse = Pick<CourseDefinition, "id" | "name" | "status">;

const asError = (cause: unknown, fallback: string) => cause instanceof Error ? cause : new Error(fallback);
const isAborted = (cause: unknown) => isApiError(cause) && cause.kind === "aborted";
const isConflict = (cause: unknown) => isApiError(cause) && cause.status === 409;

/**
 * Admin-only report template workspace. Reads start when a template screen activates them, so opening the
 * campus settings tab does not call the template API. Drafts stay in the editor; this hook keeps server truth.
 */
export function useReportTemplateState(onNotify: (message: string) => void, requester: ReportTemplateRequester | null, scopeKey: string | null) {
  const [active, setActive] = useState(false);
  const [bindingsActive, setBindingsActive] = useState(false);
  const [templates, setTemplates] = useState<ReportTemplateSummary[]>([]);
  const [listState, setListState] = useState<{ isLoading: boolean; error: Error | null; loaded: boolean }>({ isLoading: false, error: null, loaded: false });
  const [listRetry, setListRetry] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, ReportTemplateDetail>>({});
  const [detailState, setDetailState] = useState<{ isLoading: boolean; error: Error | null }>({ isLoading: false, error: null });
  const [detailRetry, setDetailRetry] = useState(0);
  const [bindings, setBindings] = useState<ReportTemplateBindings | null>(null);
  const [courses, setCourses] = useState<ReportTemplateCourse[]>([]);
  const [bindingState, setBindingState] = useState<{ isLoading: boolean; error: Error | null }>({ isLoading: false, error: null });
  const [bindingRetry, setBindingRetry] = useState(0);
  const scope = useRef(scopeKey);
  scope.current = scopeKey;

  useEffect(() => {
    setActive(false); setBindingsActive(false); setTemplates([]); setDetails({}); setSelectedId(null); setBindings(null); setCourses([]);
    setListState({ isLoading: false, error: null, loaded: false });
    setDetailState({ isLoading: false, error: null });
    setBindingState({ isLoading: false, error: null });
  }, [scopeKey]);

  const applyDetail = useCallback((detail: ReportTemplateDetail) => {
    setDetails((current) => ({ ...current, [detail.template.id]: detail }));
    setTemplates((current) => current.some((item) => item.id === detail.template.id)
      ? current.map((item) => item.id === detail.template.id ? detail.template : item)
      : [...current, detail.template]);
  }, []);

  useEffect(() => {
    if (!requester || !scopeKey || !active) return;
    const controller = new AbortController();
    setListState((current) => ({ ...current, isLoading: true, error: null }));
    listReportTemplates(requester, controller.signal)
      .then((items) => { if (!controller.signal.aborted) { setTemplates(items); setListState({ isLoading: false, error: null, loaded: true }); } })
      .catch((cause: unknown) => {
        if (controller.signal.aborted || isAborted(cause)) return;
        setListState({ isLoading: false, error: asError(cause, "템플릿 목록을 불러오지 못했어요."), loaded: false });
      });
    return () => controller.abort();
  }, [active, listRetry, requester, scopeKey]);

  const fetchDetail = useCallback(async (id: string, signal?: AbortSignal) => {
    if (!requester) return;
    const detail = await getReportTemplate(requester, id, signal);
    if (!signal?.aborted) applyDetail(detail);
  }, [applyDetail, requester]);

  useEffect(() => {
    if (!requester || !scopeKey || !active || !selectedId) return;
    const controller = new AbortController();
    setDetailState({ isLoading: true, error: null });
    fetchDetail(selectedId, controller.signal)
      .then(() => { if (!controller.signal.aborted) setDetailState({ isLoading: false, error: null }); })
      .catch((cause: unknown) => {
        if (controller.signal.aborted || isAborted(cause)) return;
        setDetailState({ isLoading: false, error: asError(cause, "템플릿을 불러오지 못했어요.") });
      });
    return () => controller.abort();
  }, [active, detailRetry, fetchDetail, requester, scopeKey, selectedId]);

  const fetchBindings = useCallback(async (signal?: AbortSignal) => {
    if (!requester) return;
    const [nextBindings, nextCourses] = await Promise.all([
      getReportTemplateBindings(requester, signal),
      getCourses(requester, true, signal),
    ]);
    if (signal?.aborted) return;
    setBindings(nextBindings);
    setCourses(nextCourses.map(({ id, name, status }) => ({ id, name, status })));
  }, [requester]);

  useEffect(() => {
    if (!requester || !scopeKey || !bindingsActive) return;
    const controller = new AbortController();
    setBindingState({ isLoading: true, error: null });
    fetchBindings(controller.signal)
      .then(() => { if (!controller.signal.aborted) setBindingState({ isLoading: false, error: null }); })
      .catch((cause: unknown) => {
        if (controller.signal.aborted || isAborted(cause)) return;
        setBindingState({ isLoading: false, error: asError(cause, "적용 범위를 불러오지 못했어요.") });
      });
    return () => controller.abort();
  }, [bindingRetry, bindingsActive, fetchBindings, requester, scopeKey]);

  const requireRequester = () => {
    if (!requester || !scope.current) throw new Error("리포트 템플릿 API에 연결되어 있지 않아요.");
    return requester;
  };

  const create = useAsyncCommand(async (input: CreateReportTemplateInput) => {
    const detail = await createReportTemplate(requireRequester(), input);
    applyDetail(detail);
    onNotify("템플릿을 만들었어요.");
    return detail;
  });

  /** On 409 the latest detail is read again so the editor can keep its draft and save over the new version. */
  const withConflictReload = async <T,>(action: () => Promise<T>, reload: () => Promise<void>) => {
    try { return await action(); } catch (cause) {
      if (isConflict(cause)) await reload().catch(() => undefined);
      throw cause;
    }
  };

  const saveDraft = useAsyncCommand(async (input: SaveReportTemplateDraftInput & { startsNewVersion?: boolean }) => {
    const detail = await withConflictReload(() => saveReportTemplateDraft(requireRequester(), input), () => fetchDetail(input.templateId));
    applyDetail(detail);
    const draft = detail.versions.find((version) => version.status === "DRAFT");
    onNotify(input.startsNewVersion && draft ? `v${draft.revision} 초안을 만들었어요.` : "초안을 저장했어요.");
    return detail;
  });

  const publish = useAsyncCommand(async (input: PublishReportTemplateInput) => {
    const detail = await withConflictReload(() => publishReportTemplate(requireRequester(), input), () => fetchDetail(input.templateId));
    applyDetail(detail);
    onNotify(`${revisionWithObjectParticle(input.revision)} 게시했어요.`);
    return detail;
  });

  const saveBindings = useAsyncCommand(async (input: ReportTemplateBindings) => {
    const saved = await withConflictReload(() => replaceReportTemplateBindings(requireRequester(), input), () => fetchBindings());
    setBindings(saved);
    onNotify("적용 범위를 저장했어요.");
    return saved;
  });

  const activate = useCallback(() => setActive(true), []);
  const activateBindings = useCallback(() => { setActive(true); setBindingsActive(true); }, []);

  return {
    query: {
      templates: { data: templates, ...listState, retry: () => setListRetry((value) => value + 1), activate },
      detail: {
        data: selectedId ? details[selectedId] ?? null : null,
        ...detailState,
        retry: () => setDetailRetry((value) => value + 1),
        select: setSelectedId,
      },
      bindings: {
        data: bindings,
        courses,
        ...bindingState,
        retry: () => setBindingRetry((value) => value + 1),
        activate: activateBindings,
      },
    },
    commands: { create, saveDraft, publish, saveBindings },
  };
}

export type ReportTemplateWorkspace = ReturnType<typeof useReportTemplateState>;
