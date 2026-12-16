import { useCallback, useRef, useState } from "react";
import type { ApiClient } from "../../shared/api/api-client";
import { ApiError } from "../../shared/api/api-error";
import { getStudentDetail } from "../../entities/student/api/student-directory-repository";
import { changeParentLink, getParentLinkHistory, getParentLinks, issueParentLink } from "../../entities/parent/api/parent-link-repository";
import type { ParentLink, ParentLinkIssue } from "../../entities/parent/models";
import type { ParentLinksWorkspace } from "../../entities/parent/view-state";
import { guardianRealName } from "../../entities/guardian/guardian-display";
import { useCurriculumQuery } from "./useCurriculumQuery";
export function useParentLinksState(client: ApiClient | null, accountScope: string | null, studentId: string | null): ParentLinksWorkspace {
  const [selectedId, select] = useState<string | null>(null), [pending, setPending] = useState(false);
  const scope = client && accountScope && selectedId && selectedId === studentId ? `${accountScope}:${studentId}` : null;
  const currentScope = useRef(scope); currentScope.current = scope;
  const query = useCurriculumQuery(scope, useCallback(async (signal: AbortSignal) => {
    for (let page = 0; ; page++) {
      const result = await getParentLinks(client!, page, signal);
      const student = result.items.find(item => item.studentId === selectedId);
      if (student) return student;
      if (!result.items.length || !result.size || (page + 1) * result.size >= result.total) {
        throw new Error("이 학생의 보호자 링크를 찾을 수 없습니다.");
      }
    }
  }, [client, selectedId]));
  const selected = scope && query.data?.studentId === selectedId ? query.data : null;
  const guardians = useCurriculumQuery(scope && selected ? `${scope}:${selected.studentId}` : null, useCallback(async (signal: AbortSignal) => {
    const detail = await getStudentDetail(client!, selectedId!, signal);
    return detail.guardians.map(g => ({ relationId: g.relationId, label: guardianRealName(g.name) ? `${g.displayName} · ${g.relationshipLabel}` : g.displayName, primary: g.primary, phoneLast4: g.phone.replace(/[^0-9]/g, "").slice(-4) }));
  }, [client, selectedId]));
  const linkId = selected?.link?.id;
  const history = useCurriculumQuery(scope && linkId ? `${scope}:${linkId}` : null, useCallback((signal: AbortSignal) => getParentLinkHistory(client!, linkId!, signal), [client, linkId]));
  const latest = useRef(query); latest.current = query;
  const assertScope = (captured: string | null) => { if (!client || !captured || captured !== currentScope.current) throw new ApiError({ kind: "aborted", message: "관리 화면을 다시 열어 주세요." }); };
  const update = (link: ParentLink) => { const q = latest.current; if (q.data) q.apply({ ...q.data, link }); history.retry(); };
  const running = useRef(false);
  const run = async <T,>(action: () => Promise<T>) => {
    if (running.current) throw new Error("처리 중입니다.");
    const captured = scope; assertScope(captured); running.current = true; setPending(true);
    try { const result = await action(); assertScope(captured); return result; }
    catch (cause) { if (captured === currentScope.current) { latest.current.retry(); history.retry(); } throw cause; }
    finally { running.current = false; setPending(false); }
  };
  return { query, selected, select, guardians, history, pending,
    issue: (input: ParentLinkIssue) => run(async () => { const result = await issueParentLink(client!, input); assertScope(scope); update(result.link); return result; }),
    change: (action, link) => run(async () => { const result = await changeParentLink(client!, action, link); assertScope(scope); update(result); }),
  };
}
