import { useCallback, useRef, useState } from "react";
import type { ApiClient } from "../../shared/api/api-client";
import { ApiError } from "../../shared/api/api-error";
import { getStudentDetail } from "../../entities/student/api/student-directory-repository";
import { changeParentLink, getParentLinkHistory, getParentLinks, issueParentLink } from "../../entities/parent/api/parent-link-repository";
import type { ParentLink, ParentLinkIssue } from "../../entities/parent/models";
import type { ParentLinksWorkspace } from "../../entities/parent/view-state";
import { guardianRealName } from "../../entities/guardian/guardian-display";
import { useCurriculumQuery } from "./useCurriculumQuery";
export function useParentLinksState(client: ApiClient | null, accountScope: string | null): ParentLinksWorkspace {
  const [enabled, setEnabled] = useState(false), [page, changePage] = useState(0), [selectedId, select] = useState<string | null>(null), [pending, setPending] = useState(false);
  const scope = client && enabled ? accountScope : null;
  const currentScope = useRef(scope); currentScope.current = scope;
  const query = useCurriculumQuery(scope ? `${scope}:${page}` : null, useCallback((signal: AbortSignal) => getParentLinks(client!, page, signal), [client, page]));
  const selected = query.data?.items.find(item => item.studentId === selectedId) ?? null;
  const guardians = useCurriculumQuery(scope && selected ? `${scope}:${selected.studentId}` : null, useCallback(async (signal: AbortSignal) => {
    const detail = await getStudentDetail(client!, selectedId!, signal);
    return detail.guardians.map(g => ({ relationId: g.relationId, label: guardianRealName(g.name) ? `${g.displayName} · ${g.relationshipLabel}` : g.displayName, primary: g.primary, phoneLast4: g.phone.replace(/[^0-9]/g, "").slice(-4) }));
  }, [client, selectedId]));
  const linkId = selected?.link?.id;
  const history = useCurriculumQuery(scope && linkId ? `${scope}:${linkId}` : null, useCallback((signal: AbortSignal) => getParentLinkHistory(client!, linkId!, signal), [client, linkId]));
  const latest = useRef(query); latest.current = query;
  const assertScope = (captured: string | null) => { if (!client || !captured || captured !== currentScope.current) throw new ApiError({ kind: "aborted", message: "관리 화면을 다시 열어 주세요." }); };
  const update = (link: ParentLink) => { const q = latest.current; if (q.data) q.apply({ ...q.data, items: q.data.items.map(item => item.studentId === link.studentId ? { ...item, link } : item) }); history.retry(); };
  const running = useRef(false);
  const run = async <T,>(action: () => Promise<T>) => {
    if (running.current) throw new Error("처리 중입니다.");
    const captured = scope; assertScope(captured); running.current = true; setPending(true);
    try { const result = await action(); assertScope(captured); return result; }
    catch (cause) { if (captured === currentScope.current) { latest.current.retry(); history.retry(); } throw cause; }
    finally { running.current = false; setPending(false); }
  };
  return { query: { ...query, page, setPage: next => { select(null); changePage(next); } }, selected, select, setEnabled, guardians, history, pending,
    issue: (input: ParentLinkIssue) => run(async () => { const result = await issueParentLink(client!, input); assertScope(scope); update(result.link); return result; }),
    change: (action, link) => run(async () => { const result = await changeParentLink(client!, action, link); assertScope(scope); update(result); }),
  };
}
