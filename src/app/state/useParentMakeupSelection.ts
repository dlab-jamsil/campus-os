import { useCallback, useRef, useState } from "react";
import type { ApiClient } from "../../shared/api/api-client";
import { isApiError } from "../../shared/api/api-error";
import { getParentMakeupCandidates, requestParentMakeupContact, selectParentMakeup } from "../../entities/parent/api/parent-makeup-repository";
import { useCurriculumQuery } from "./useCurriculumQuery";

export function useParentMakeupSelection(client: ApiClient, id: string | null, onSelected: () => void) {
  const query = useCurriculumQuery(id, useCallback((signal: AbortSignal) => getParentMakeupCandidates(client, id!, signal), [client, id]));
  const [pending, setPending] = useState(false), [notice, setNotice] = useState(""), [confirmed, setConfirmed] = useState<string | null>(null);
  const busy = useRef(false);
  const requestContact = async () => {
    if (!id || !query.data || query.error || query.isLoading || busy.current) return;
    busy.current = true; setPending(true); setNotice("");
    try {
      query.apply(await requestParentMakeupContact(client, id, query.data.version));
    } catch (cause) {
      if (isApiError(cause) && cause.status === 409) {
        setNotice("보강 일정이 변경되었어요. 최신 목록을 확인해 주세요.");
        query.retry();
      } else setNotice("연락 요청을 확인하지 못했어요. 다시 시도해 주세요.");
    } finally { busy.current = false; setPending(false); }
  };
  const select = async (sessionId: number, slotKey?: string) => {
    if (!id || !query.data || query.error || query.isLoading || busy.current) return;
    busy.current = true; setPending(true); setNotice("");
    try { const scheduledAt = await selectParentMakeup(client, id, sessionId, query.data.version, slotKey); setConfirmed(scheduledAt); onSelected(); }
    catch (cause) {
      setNotice(isApiError(cause) && cause.status === 409 ? "보강 일정이 변경되었거나 이미 선택되었어요. 최신 목록을 확인한 뒤 다시 선택해 주세요." : "선택 결과를 확인하지 못했어요. 최신 목록과 일정을 확인한 뒤 다시 시도해 주세요.");
      query.retry(); onSelected();
    } finally { busy.current = false; setPending(false); }
  };
  return { query, pending, notice, confirmed, select, requestContact };
}
