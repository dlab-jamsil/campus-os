import { useCallback, useEffect, useState } from "react";
import type { ContestCandidate, ContestGuide, ContestSource, CreateContestSourceInput, SaveContestCandidateInput, SaveContestInput } from "../../entities/contest/contest-guides";
import { changeContestStatus, collectContestSource, createContestSource, deleteContest, getContestCandidateDiff, getContestCandidates, getContestSources, getContests, publishContestCandidate, rejectContestCandidate, saveContest, saveContestCandidate, type ContestRequester } from "../../entities/contest/contest-repository";
import { getContestRegistrations } from "../../entities/contest/contest-registrations";
import { useKeyedResources } from "../../shared/lib/keyed-resources";
import { useContestRegistrationCommands } from "./useContestRegistrationCommands";
import { useAsyncCommand } from "./async-command";

export function useContestState(onNotify: (message: string) => void, requester: ContestRequester | null, scopeKey: string | null, canReview = false, canReadRegistrations = false, canManageRegistrations = false) {
  const [items, setItems] = useState<ContestGuide[]>([]);
  const [sources, setSources] = useState<ContestSource[]>([]);
  const [candidates, setCandidates] = useState<ContestCandidate[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [reviewError, setReviewError] = useState<Error | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const retry = useCallback(() => setRetryKey((value) => value + 1), []);
  const loadRegistrations = useCallback(async (contestId: string, signal: AbortSignal) => {
    if (!requester) throw new Error("대회 접수 명단을 볼 권한이 없습니다.");
    return getContestRegistrations(requester, contestId, signal);
  }, [requester]);
  // 서버가 캠퍼스와 담당 학생 범위를 검증합니다.
  const registrations = useKeyedResources(canReadRegistrations && requester ? scopeKey : null, items.map((item) => item.id), canReadRegistrations && requester ? loadRegistrations : null);
  const registrationCommands = useContestRegistrationCommands(requester, canManageRegistrations, registrations.retry, onNotify);
  useEffect(() => {
    if (!requester || !scopeKey) { setItems([]); setSources([]); setCandidates([]); setError(null); setReviewError(null); return; }
    const controller = new AbortController(); setIsLoading(true);
    const base = getContests(requester, controller.signal).then((next) => { if (!controller.signal.aborted) { setItems(next); setError(null); } }).catch((cause) => { if (!controller.signal.aborted) setError(cause instanceof Error ? cause : new Error("대회 정보를 불러오지 못했습니다.")); });
    const review = canReview ? Promise.all([getContestSources(requester, controller.signal), getContestCandidates(requester, controller.signal)]).then(([nextSources, nextCandidates]) => { if (!controller.signal.aborted) { setSources(nextSources); setCandidates(nextCandidates); setReviewError(null); } }).catch((cause) => { if (!controller.signal.aborted) setReviewError(cause instanceof Error ? cause : new Error("수집 정보를 불러오지 못했습니다.")); }) : Promise.resolve();
    void Promise.allSettled([base, review]).finally(() => { if (!controller.signal.aborted) setIsLoading(false); });
    return () => controller.abort();
  }, [canReview, requester, retryKey, scopeKey]);
  const save = useAsyncCommand(async (input: SaveContestInput) => { if (!requester || !canReview) throw new Error("대회 관리 권한이 없습니다."); const saved = await saveContest(requester, input); setItems((current) => [saved, ...current.filter((item) => item.id !== saved.id)]); onNotify(input.id ? "대회 정보를 저장했습니다." : "대회 초안을 만들었습니다."); return saved; });
  const publish = useAsyncCommand(async (input: Pick<ContestGuide, "id" | "version">) => { if (!requester || !canReview) throw new Error("대회 관리 권한이 없습니다."); const saved = await changeContestStatus(requester, input, "publish"); setItems((current) => current.map((item) => item.id === saved.id ? saved : item)); onNotify("대회 정보를 게시했습니다."); return saved; });
  const end = useAsyncCommand(async (input: Pick<ContestGuide, "id" | "version">) => { if (!requester || !canReview) throw new Error("대회 관리 권한이 없습니다."); const saved = await changeContestStatus(requester, input, "end"); setItems((current) => current.map((item) => item.id === saved.id ? saved : item)); onNotify("대회를 종료 상태로 변경했습니다."); return saved; });
  const remove = useAsyncCommand(async (input: Pick<ContestGuide, "id" | "version">) => { if (!requester || !canReview) throw new Error("대회 삭제 권한이 없습니다."); await deleteContest(requester, input); setItems((current) => current.filter((item) => item.id !== input.id)); setCandidates((current) => current.map((item) => item.contestId === input.id ? { ...item, contestId: null } : item)); onNotify("대회 정보를 삭제했습니다."); });
  const collect = useAsyncCommand(async (input: Pick<ContestSource, "id" | "version">) => { if (!requester || !canReview) throw new Error("대회 수집 권한이 없습니다."); const saved = await collectContestSource(requester, input); const nextCandidates = await getContestCandidates(requester); setSources((current) => current.map((item) => item.id === saved.id ? saved : item)); setCandidates(nextCandidates); onNotify("공식 출처 수집 결과를 반영했습니다."); return saved; });
  const connectSource = async (input: CreateContestSourceInput, successMessage: string) => {
    if (!requester || !canReview) throw new Error("대회 수집 권한이 없습니다.");
    const created = await createContestSource(requester, input);
    setSources((current) => [created, ...current.filter((item) => item.id !== created.id)]);
    const saved = await collectContestSource(requester, created);
    setSources((current) => current.map((item) => item.id === saved.id ? saved : item));
    setCandidates(await getContestCandidates(requester));
    onNotify(successMessage);
    return saved;
  };
  const connectKoi = useAsyncCommand(async () => connectSource({ name: "KOI 공식 공지", baseUrl: "https://koi.or.kr/", adapterKey: "koi", parserVersion: "koi-v1", active: true }, "KOI 공식 출처를 연결하고 수집했습니다."));
  const connectNypc = useAsyncCommand(async () => connectSource({ name: "NYPC 공식 공지", baseUrl: "https://new.nypc.co.kr/ko/", adapterKey: "nypc", parserVersion: "nypc-v1", active: true }, "NYPC 공식 출처를 연결하고 수집했습니다."));
  const connectKcf = useAsyncCommand(async () => connectSource({ name: "한국코드페어 공식 공지", baseUrl: "https://kcf.or.kr/84", adapterKey: "kcf", parserVersion: "kcf-v1", active: true }, "한국코드페어 공식 출처를 연결하고 수집했습니다."));
  const compareCandidate = useAsyncCommand(async (input: { candidateId: string; contestId: string | null }) => { if (!requester || !canReview) throw new Error("대회 후보 검수 권한이 없습니다."); return getContestCandidateDiff(requester, input.candidateId, input.contestId); });
  const saveCandidate = useAsyncCommand(async (input: SaveContestCandidateInput) => { if (!requester || !canReview) throw new Error("대회 수집 정보 검토 권한이 없습니다."); const saved = await saveContestCandidate(requester, input); setCandidates((current) => current.map((item) => item.id === saved.id ? saved : item)); onNotify("가져온 정보를 수정했습니다."); return saved; });
  const publishCandidate = useAsyncCommand(async (input: { candidateId: string; candidateVersion: number; contest: Pick<ContestGuide, "id" | "version"> | null }) => { if (!requester || !canReview) throw new Error("대회 수집 정보 검토 권한이 없습니다."); const saved = await publishContestCandidate(requester, input); setCandidates((current) => current.map((item) => item.id === saved.id ? saved : item)); setItems(await getContests(requester)); onNotify("가져온 대회 정보를 게시했습니다."); return saved; });
  const rejectCandidate = useAsyncCommand(async (input: Pick<ContestCandidate, "id" | "version">) => { if (!requester || !canReview) throw new Error("대회 수집 정보 검토 권한이 없습니다."); const saved = await rejectContestCandidate(requester, input); setCandidates((current) => current.map((item) => item.id === saved.id ? saved : item)); onNotify("수집 정보를 제외했습니다."); return saved; });
  return { query: { data: items, sources, candidates, canReview, canReadRegistrations, canManageRegistrations, isLoading, error, reviewError, retry, registrations }, commands: { ...registrationCommands, save, publish, end, remove, collect, connectKoi, connectNypc, connectKcf, compareCandidate, saveCandidate, publishCandidate, rejectCandidate } };
}
