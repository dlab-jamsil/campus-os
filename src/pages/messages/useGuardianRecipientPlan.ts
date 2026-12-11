import { useEffect, useMemo, useState } from "react";
import { allGuardiansPlan, primaryGuardianPlan, type GuardianRecipientPlan, type GuardianScope, type StudentGuardianRelation } from "../../entities/messages/message-guardian-recipients";
import type { MessageTargetStudent } from "../../entities/messages/message-target-filter";

export type LoadGuardians = (studentIds: string[], signal?: AbortSignal) => Promise<ReadonlyMap<string, StudentGuardianRelation[]>>;

/**
 * Recipient plan for a student selection. The primary scope needs no extra data; the all-guardians scope reads the
 * selected students' guardian relations once the confirmation is open, so browsing the list stays a single roster load.
 */
export function useGuardianRecipientPlan(active: boolean, scope: GuardianScope, selected: MessageTargetStudent[], loadGuardians: LoadGuardians) {
  const primary = useMemo(() => primaryGuardianPlan(selected), [selected]);
  const [state, setState] = useState<{ plan: GuardianRecipientPlan | null; error: Error | null; loading: boolean }>({ plan: null, error: null, loading: false });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    setState({ plan: null, error: null, loading: false });
    if (!active || scope !== "all" || selected.length === 0) return;
    const controller = new AbortController();
    const ids = selected.map(student => student.id);
    setState({ plan: null, error: null, loading: true });
    loadGuardians(ids, controller.signal)
      .then(relations => { if (!controller.signal.aborted) setState({ plan: allGuardiansPlan(ids, relations), error: null, loading: false }); })
      .catch((cause: unknown) => { if (!controller.signal.aborted) setState({ plan: null, error: cause instanceof Error ? cause : new Error("보호자 정보를 불러오지 못했습니다."), loading: false }); });
    return () => controller.abort();
  }, [active, scope, selected, loadGuardians, revision]);
  if (scope === "primary") return { plan: primary, loading: false, error: null, retry: () => undefined };
  return { ...state, retry: () => setRevision(value => value + 1) };
}
