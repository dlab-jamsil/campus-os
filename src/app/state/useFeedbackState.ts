import { useFeedbackWorkflow } from "./useFeedbackWorkflow";
import type { WorkflowSnapshot } from "../../entities/feedback/api/feedback-workflow";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  getAllFeedbackTargets,
  getFeedback,
  getFeedbackPage,
  getFeedbackSemesters,
  saveFeedbackDraft,
  sendFeedback,
  recordFeedbackContact,
  type FeedbackRequester,
} from "../../entities/feedback/api/feedback-repository";
import {
  feedbackDeliveryKey,
  type FeedbackDeliveryState,
  type FeedbackPhase,
  type FeedbackTarget,
  type TermFeedback,
  type FeedbackContactChannel,
} from "../../entities/feedback/api/feedback-mapper";
import { FeedbackSmsRetiredError, isFeedbackSmsRetired } from "../../entities/feedback/feedback-retired";
import { FeedbackVersionConflictError } from "../../entities/feedback/feedback-conflict";
import { isApiError } from "../../shared/api/api-error";
import { useAsyncCommand } from "./async-command";

type DraftInput = {
  target: FeedbackTarget;
  phase: FeedbackPhase;
  body: string;
  version: number | null;
};

const emptyData = {
  semesters: [] as Awaited<ReturnType<typeof getFeedbackSemesters>>["items"],
  targets: [] as FeedbackTarget[],
  entries: [] as TermFeedback[],
  deliveries: {} as Record<string, FeedbackDeliveryState>,
};

const pendingDelivery: FeedbackDeliveryState = {
  id: null,
  status: "pending",
  statusLabel: "전송 중",
  failureCode: null,
  failureReason: null,
  attemptCount: 0,
  retryable: false,
};

const mergeFeedback = <T extends typeof emptyData>(
  current: T,
  incoming: TermFeedback,
): T => {
  const existing = current.entries.find((entry) => entry.id === incoming.id);
  const saved = existing && existing.version > incoming.version ? existing : incoming;
  return {
    ...current,
    entries: [saved, ...current.entries.filter((entry) => entry.id !== saved.id)],
    targets: current.targets.map((target) => {
      const matchesTarget = target.enrollmentId === saved.enrollmentId
        && target.semester.id === saved.semester.id;
      if (!matchesTarget) return target;
      return {
        ...target,
        phases: target.phases.map((slot) => slot.phase === saved.phase
          ? {
              ...slot,
              feedbackId: saved.id,
              version: saved.version,
              status: saved.status,
              statusLabel: saved.statusLabel,
            }
          : slot),
      };
    }),
  };
};

const loadAllSemesters = async (
  requester: FeedbackRequester,
  signal?: AbortSignal,
) => {
  const first = await getFeedbackSemesters(requester, { page: 0, size: 100, signal });
  const pages = [first];
  for (let page = 1; page < first.pagination.totalPages; page += 1) {
    pages.push(await getFeedbackSemesters(requester, { page, size: 100, signal }));
  }
  return pages.flatMap((result) => result.items);
};

const loadSemesterFeedback = async (
  requester: FeedbackRequester,
  semesterId: string,
  signal?: AbortSignal,
) => {
  const first = await getFeedbackPage(requester, {
    semesterId,
    page: 0,
    size: 100,
    signal,
  });
  const pages = [first];
  for (let page = 1; page < first.pagination.totalPages; page += 1) {
    pages.push(await getFeedbackPage(requester, {
      semesterId,
      page,
      size: 100,
      signal,
    }));
  }
  return pages.flatMap((result) => result.items);
};

export function useFeedbackState(
  onNotify: (message: string) => void,
  requester: FeedbackRequester | null,
) {
  const [data, setData] = useState(emptyData);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const generationRef = useRef(0);
  const pendingRef = useRef(new Set<string>());

  const load = useCallback(async (signal?: AbortSignal) => {
    if (!requester) return emptyData;
    const [semesters, targets] = await Promise.all([
      loadAllSemesters(requester, signal),
      getAllFeedbackTargets(requester, signal),
    ]);
    const feedbackPages = await Promise.all(
      semesters.map((semester) =>
        loadSemesterFeedback(requester, semester.id, signal)),
    );
    return {
      semesters,
      targets,
      entries: feedbackPages.flat(),
      deliveries: {},
    };
  }, [requester]);

  useEffect(() => {
    if (!requester) {
      generationRef.current += 1;
      setData(emptyData);
      setError(null);
      setIsLoading(false);
      return;
    }
    const controller = new AbortController();
    const generation = ++generationRef.current;
    setIsLoading(true);
    setError(null);
    load(controller.signal)
      .then((result) => {
        if (!controller.signal.aborted && generationRef.current === generation) {
          setData((current) => ({ ...result, deliveries: current.deliveries }));
        }
      })
      .catch((cause: unknown) => {
        if (isApiError(cause) && cause.kind === "aborted") return;
        if (!controller.signal.aborted && generationRef.current === generation) {
          setError(cause instanceof Error
            ? cause
            : new Error("피드백을 불러오지 못했습니다."));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted && generationRef.current === generation) {
          setIsLoading(false);
        }
      });
    return () => controller.abort();
  }, [load, requester, retryKey]);

  const saveDraft = useAsyncCommand(async (input: DraftInput) => {
    if (!requester) throw new Error("피드백 API에 연결되어 있지 않습니다.");
    const key = `${input.target.enrollmentId}:${input.target.semester.id}:${input.phase}`;
    if (pendingRef.current.has(key)) {
      throw new Error("이미 피드백을 저장하고 있습니다.");
    }
    pendingRef.current.add(key);
    try {
      const saved = await saveFeedbackDraft(requester, {
        enrollmentId: input.target.enrollmentId,
        semesterId: input.target.semester.id,
        phase: input.phase,
        body: input.body,
        version: input.version,
      });
      setData((current) => mergeFeedback(current, saved));
      onNotify(`${input.target.student.name} ${saved.phaseLabel} 피드백을 임시저장했습니다.`);
      return saved;
    } catch (cause) {
      if (isApiError(cause) && cause.status === 409) {
        const latestPage = await getFeedbackPage(requester, {
          semesterId: input.target.semester.id,
          enrollmentId: input.target.enrollmentId,
          phase: input.phase,
          size: 1,
        });
        const latest = latestPage.items[0] ?? null;
        if (latest) setData((current) => mergeFeedback(current, latest));
        throw new FeedbackVersionConflictError(latest);
      }
      if (isFeedbackSmsRetired(cause)) throw new FeedbackSmsRetiredError();
      throw cause;
    } finally {
      pendingRef.current.delete(key);
    }
  });

  const send = useAsyncCommand(async (input: TermFeedback | { entry: TermFeedback; guardianRelationId?: string }) => {
    const entry = "entry" in input ? input.entry : input;
    const guardianRelationId = "entry" in input ? input.guardianRelationId : undefined;
    if (!requester) throw new Error("피드백 API에 연결되어 있지 않습니다.");
    const deliveryKey = feedbackDeliveryKey(entry.id, entry.version);
    const key = `send:${deliveryKey}`;
    if (pendingRef.current.has(key)) {
      throw new Error("이미 피드백을 전송하고 있습니다.");
    }
    pendingRef.current.add(key);
    const previousDelivery = data.deliveries[deliveryKey];
    setData((current) => ({
      ...current,
      deliveries: { ...current.deliveries, [deliveryKey]: pendingDelivery },
    }));
    try {
      const result = await sendFeedback(requester, {
        feedbackId: entry.id,
        version: entry.version,
        guardianRelationId,
      });
      setData((current) => ({
        ...mergeFeedback(current, result.feedback),
        deliveries: { ...current.deliveries, [deliveryKey]: result.delivery },
      }));
      if (result.delivery.status === "sent") {
        onNotify(`${result.feedback.phaseLabel} 피드백을 보호자에게 전송했습니다.`);
      } else if (result.delivery.status === "pending") {
        onNotify("피드백 전송을 처리하고 있습니다. 결과가 확정되면 다시 확인해 주세요.");
      } else if (result.delivery.status === "unknown") {
        onNotify("전송 결과를 확인할 수 없습니다. 성공으로 처리하지 않고 확인이 필요합니다.");
      } else {
        onNotify(result.delivery.retryable
          ? "피드백 전송에 실패했습니다. 다시 시도할 수 있습니다."
          : "피드백 전송에 실패했습니다. 관리자 확인이 필요합니다.");
      }
      return result;
    } catch (cause) {
      setData((current) => {
        const deliveries = { ...current.deliveries };
        if (previousDelivery) deliveries[deliveryKey] = previousDelivery;
        else delete deliveries[deliveryKey];
        return { ...current, deliveries };
      });
      if (isApiError(cause) && cause.status === 409) {
        const latest = await getFeedback(requester, entry.id);
        setData((current) => mergeFeedback(current, latest));
        throw new FeedbackVersionConflictError(latest);
      }
      if (isFeedbackSmsRetired(cause)) throw new FeedbackSmsRetiredError();
      throw cause;
    } finally {
      pendingRef.current.delete(key);
    }
  });

  const recordContact = useAsyncCommand(async (input: {
    target: FeedbackTarget;
    phase: FeedbackPhase;
    channel: FeedbackContactChannel;
    guardianRelationId?: string;
    contactedAt: string;
    note: string;
    idempotencyKey: string;
  }) => {
    if (!requester) throw new Error("피드백 API에 연결되어 있지 않습니다.");
    const key = `contact:${input.idempotencyKey}`;
    if (pendingRef.current.has(key)) throw new Error("이미 연락 기록을 저장하고 있습니다.");
    pendingRef.current.add(key);
    try {
      const record = await recordFeedbackContact(requester, {
        enrollmentId: input.target.enrollmentId,
        semesterId: input.target.semester.id,
        phase: input.phase,
        channel: input.channel,
        guardianRelationId: input.guardianRelationId,
        contactedAt: input.contactedAt,
        note: input.note,
        idempotencyKey: input.idempotencyKey,
      });
      setData((current) => ({
        ...current,
        targets: current.targets.map((target) =>
          target.enrollmentId !== input.target.enrollmentId
            ? target
            : {
                ...target,
                phases: target.phases.map((slot) =>
                  slot.phase === input.phase
                    ? { ...slot, status: "sent", statusLabel: "연락 완료" }
                    : slot),
              }),
      }));
      onNotify(`${input.target.student.name} ${record.phaseLabel} 연락 기록을 저장했습니다.`);
      return record;
    } finally {
      pendingRef.current.delete(key);
    }
  });

  const synchronizeWorkflow = useCallback((snapshot: WorkflowSnapshot) => {
    setData((current) => {
      const merged = snapshot.entry ? mergeFeedback(current, snapshot.entry) : current;
      return { ...merged, targets: merged.targets.map((target) => target.enrollmentId === snapshot.target.enrollmentId && target.semester.id === snapshot.target.semester.id ? snapshot.target : target) };
    });
  }, []);
  const workflow = useFeedbackWorkflow(requester, synchronizeWorkflow);

  return {
    readWorkflow: workflow.read,
    query: {
      data,
      isLoading,
      error,
      retry: () => setRetryKey((key) => key + 1),
    },
    commands: { saveDraft, send, recordContact, mutateWorkflow: workflow.mutate },
  };
}
