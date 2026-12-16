import { useCallback, useEffect, useRef, useState } from "react";
import type { AuthenticatedRequester } from "../../entities/schedule/api/schedule-repository";
import type { PortfolioAction, PortfolioPage, PortfolioReview, PortfolioSave } from "../../entities/portfolio/model";
import { actOnPortfolio, getAllStudentPortfolio, getPortfolio, reviewPortfolio, savePortfolio } from "../../entities/portfolio/api/portfolio-repository";
import { uploadPortfolioMedia, type PortfolioUploadInput } from "../../entities/portfolio/api/media-repository";
import { isApiError } from "../../shared/api/api-error";
import { useAsyncCommand } from "./async-command";

export type PortfolioAccess = { requester: AuthenticatedRequester; scopeKey: string; studentId: string | null; canReview: boolean };
const empty: PortfolioPage = { items: [], total: 0, page: 0, size: 20 };
export function usePortfolioState(access: PortfolioAccess | null) {
  const requester = access?.requester ?? null;
  const scope = access ? `${access.scopeKey}:${access.studentId ?? "queue"}:${access.canReview}` : "";
  const studentId = access?.studentId ?? null;
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState({ scope: "", data: empty, isLoading: false, error: null as Error | null });
  const activeScope = useRef(scope);
  activeScope.current = scope;
  const busy = useRef(false);
  const retry = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => setPage(0), [scope]);
  useEffect(() => {
    if (!requester || !scope) return;
    const abort = new AbortController();
    setResult(previous => ({ scope, data: previous.scope === scope && previous.data.page === page ? previous.data : empty, isLoading: true, error: null }));
    // 학생 범위는 전체 작품을 읽어 필터 건수를 정확히 보여 주고, 검토 대기열은 기존 페이지 단위를 유지한다.
    (studentId ? getAllStudentPortfolio(requester, studentId, abort.signal) : getPortfolio(requester, studentId, page, abort.signal)).then(data => {
      if (abort.signal.aborted) return;
      if (!studentId) {
        const lastPage = Math.max(0, Math.ceil(data.total / data.size) - 1);
        if (page > lastPage) {
          setPage(lastPage);
          return;
        }
      }
      setResult({ scope, data, isLoading: false, error: null });
    }).catch(cause => { if (!abort.signal.aborted) setResult({ scope, data: empty, isLoading: false, error: cause instanceof Error ? cause : new Error("작품을 불러오지 못했어요.") }); });
    const timer = window.setInterval(retry, 45_000);
    return () => { abort.abort(); window.clearInterval(timer); };
  }, [requester, scope, studentId, page, revision, retry]);
  const run = async <T,>(owner: string, handler: (requester: AuthenticatedRequester) => Promise<T>, review = false): Promise<T> => {
    if (!access || (review && !access.canReview) || (!access.canReview && owner !== access.studentId)) throw new Error("이 학생의 작품을 변경할 권한이 없어요.");
    if (busy.current) throw new Error("진행 중인 작업을 기다려 주세요.");
    const startedScope = scope;
    busy.current = true;
    try {
      const value = await handler(access.requester);
      if (activeScope.current !== startedScope) throw new Error("화면이 바뀌었어요. 현재 학생의 작품을 다시 확인해 주세요.");
      retry();
      return value;
    } catch (cause) {
      if (isApiError(cause) && [403, 404, 409].includes(cause.status ?? 0) && activeScope.current === startedScope) retry();
      throw cause;
    } finally { busy.current = false; }
  };
  const save = useAsyncCommand((input: PortfolioSave) => run(input.studentId, client => savePortfolio(client, input), input.publish));
  const act = useAsyncCommand(({ work, action }: PortfolioAction) => run(work.studentId, client => actOnPortfolio(client, work, action)));
  const review = useAsyncCommand((input: PortfolioReview) => run(input.work.studentId, client => reviewPortfolio(client, input), true));
  const upload = useAsyncCommand(({ studentId: owner, file, onPhase }: PortfolioUploadInput) => run(owner, client => uploadPortfolioMedia(client, owner, file, onPhase)));
  return { query: { ...(result.scope === scope && scope ? result : { data: empty, isLoading: Boolean(scope), error: null }), retry }, page, setPage, commands: { save, act, review, upload } };
}
export type PortfolioState = ReturnType<typeof usePortfolioState>;
