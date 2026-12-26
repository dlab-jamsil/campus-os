import { useCallback, useEffect, useRef, useState } from "react";
import { revealCounselingPhone, addCounselingContact, addCounselingNote, assignCounselingLead, changeCounselingStatus, convertCounselingLead, createCounselingLead, getCounselingAssignees, getCounselingDetail, getCounselingLeads, type CounselingAssignee, type CounselingDetail, type CounselingLead, type CounselingPage, type CreateCounselingLeadInput, type LeadStatus } from "../../entities/counseling/api/counseling-repository";
import type { AuthenticatedRequester } from "../../entities/schedule/api/schedule-repository";
import { useAsyncCommand } from "./async-command";

const emptyPage: CounselingPage = { items: [], page: 0, size: 100, totalElements: 0, totalPages: 0, statusCounts: {} };
const asError = (cause: unknown) => cause instanceof Error ? cause : new Error("상담 정보를 불러오지 못했습니다.");

export function useCounselingState(onNotify: (message: string) => void, requester: AuthenticatedRequester | null) {
  const generation = useRef(0);
  const selected = useRef<number | null>(null);
  const [page, setPage] = useState(emptyPage); const [detail, setDetail] = useState<CounselingDetail | null>(null);
  const [assignees, setAssignees] = useState<CounselingAssignee[]>([]); const [selectedId, setSelectedId] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(false); const [error, setError] = useState<Error | null>(null); const [retryKey, setRetryKey] = useState(0);
  const [conflictId, setConflictId] = useState<number | null>(null);
  const retry = useCallback(() => setRetryKey((value) => value + 1), []);
  const reload = useCallback(async (activeRequester: AuthenticatedRequester, preferredId: number, conflict = false) => {
    const request = ++generation.current;
    const [nextPage, nextAssignees] = await Promise.all([getCounselingLeads(activeRequester), getCounselingAssignees(activeRequester)]);
    if (request !== generation.current) return;
    const nextId = preferredId && nextPage.items.some((item) => item.leadId === preferredId) ? preferredId : nextPage.items[0]?.leadId ?? null;
    setConflictId(conflict ? preferredId : null);
    setPage(nextPage); setAssignees(nextAssignees); setSelectedId(nextId);
    selected.current = nextId;
    const nextDetail = nextId ? await getCounselingDetail(activeRequester, nextId) : null;
    if (request === generation.current) setDetail(nextDetail);
  }, []);
  useEffect(() => {
    const request = ++generation.current;
    setConflictId(null);
    if (!requester) { selected.current = null; setIsLoading(false); setPage(emptyPage); setDetail(null); setAssignees([]); setSelectedId(null); setError(null); return; }
    const controller = new AbortController(); setIsLoading(true); setError(null);
    Promise.all([getCounselingLeads(requester, controller.signal), getCounselingAssignees(requester, controller.signal)]).then(async ([nextPage, nextAssignees]) => {
      if (controller.signal.aborted || request !== generation.current) return; const nextId = nextPage.items[0]?.leadId ?? null;
      setPage(nextPage); setAssignees(nextAssignees); setSelectedId(nextId); selected.current = nextId; const nextDetail = nextId ? await getCounselingDetail(requester, nextId, controller.signal) : null; if (!controller.signal.aborted && request === generation.current) setDetail(nextDetail);
    }).catch((cause) => { if (!controller.signal.aborted && request === generation.current) setError(asError(cause)); }).finally(() => { if (!controller.signal.aborted && request === generation.current) setIsLoading(false); });
    return () => { controller.abort(); generation.current += 1; };
  }, [requester, retryKey]);
  const select = useCallback(async (leadId: number | null) => {
    if (!requester) return;
    const request = ++generation.current; selected.current = leadId;
    setConflictId(null);
    setSelectedId(leadId); setDetail(null); setError(null); setIsLoading(leadId !== null);
    if (leadId === null) return;
    try { const next = await getCounselingDetail(requester, leadId); if (request === generation.current) setDetail(next); }
    catch (cause) { if (request === generation.current) setError(asError(cause)); }
    finally { if (request === generation.current) setIsLoading(false); }
  }, [requester]);
  const create = useAsyncCommand(async (input: CreateCounselingLeadInput) => {
    if (!requester) throw new Error("상담 API에 연결되어 있지 않습니다.");
    const saved = await createCounselingLead(requester, input);
    await reload(requester, saved.lead.leadId);
    onNotify("새 상담을 등록했습니다.");
    return saved;
  });
  const canonical = async (action: (lead: CounselingLead) => Promise<CounselingDetail>, message: string) => {
    if (!requester || !detail) throw new Error("상담 API에 연결되어 있지 않습니다.");
    try { const saved = await action(detail.lead); if (selected.current === saved.lead.leadId) { setDetail(saved); await reload(requester, saved.lead.leadId); } onNotify(message); return saved; }
    catch (cause) { if (cause && typeof cause === "object" && "status" in cause && cause.status === 409 && selected.current === detail.lead.leadId) await reload(requester, detail.lead.leadId, true); throw cause; }
  };
  const saveMemo = useAsyncCommand((content: string) => canonical((lead) => addCounselingNote(requester!, lead.leadId, content), "상담 메모를 저장했습니다."));
  const completeContact = useAsyncCommand<void>(async () => { await canonical((lead) => addCounselingContact(requester!, lead), "연락 완료로 기록했습니다."); });
  const changeStatus = useAsyncCommand((input: { status: LeadStatus; nextContactAt: string | null }) => canonical((lead) => changeCounselingStatus(requester!, lead, input.status, input.nextContactAt), "상담 상태를 변경했습니다."));
  const assign = useAsyncCommand((assigneeAccountId: number | null) => canonical((lead) => assignCounselingLead(requester!, lead, assigneeAccountId), "상담 담당자를 변경했습니다."));
  const convert = useAsyncCommand(async (classId: number) => { if (!requester || !detail) throw new Error("상담 API에 연결되어 있지 않습니다."); const result = await convertCounselingLead(requester, detail.lead, classId); if (selected.current === detail.lead.leadId) await reload(requester, detail.lead.leadId); onNotify(result.alreadyConverted ? "이미 전환된 학생 정보를 확인했습니다." : "정식 학생으로 전환했습니다."); return result; });
  const revealPhone = async (leadId: number) => {
    if (!requester || selected.current !== leadId) throw new Error("상담을 다시 선택해 주세요.");
    return revealCounselingPhone(requester, leadId);
  };
  return { revealPhone, query: { data: { page, detail, assignees, selectedId, conflictId }, isLoading, error, retry, select }, commands: { create, saveMemo, completeContact, changeStatus, assign, convert } };
}
