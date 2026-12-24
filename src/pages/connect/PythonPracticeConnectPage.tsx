import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { PythonPracticeRequester } from "../../entities/integration/api/python-practice-repository";
import type { PythonPracticeAuthorizationRequest } from "../../entities/integration/models";
import { UntrustedRedirectError, usePythonPracticeConnect, type PythonPracticeConnectState } from "../../features/integration/usePythonPracticeConnect";
import { isApiError } from "../../shared/api/api-error";
import { brandFullName } from "../../shared/config/brand";
import { BrandMark } from "../../shared/ui/BrandMark";
import { ErrorReportCopy } from "../../shared/ui/ErrorReportCopy";
import { actionLabels, denialCopy, failedCopy, pausedCopy, progressCopy, untrustedRedirectCopy, type ConnectAction, type ConnectCopy } from "./python-practice-connect-copy";
import styles from "./PythonPracticeConnectPage.module.css";

type Props = {
  /** 검증을 통과한 쿼리. null이면 로그인 여부와 무관하게 잘못된 요청으로 안내한다. */
  request: PythonPracticeAuthorizationRequest | null;
  /** 로그인한 계정의 표시 이름. 공용 기기에서 어느 계정으로 이동하는지 확인하게 한다. */
  displayName: string | null;
  passwordChangeRequired: boolean;
  /** 이용 자격 확인과 발급에 쓰는 인증된 요청자. 임시 비밀번호 단계에서는 null이다. */
  requester: PythonPracticeRequester | null;
  onChangePassword: () => void;
  onSwitchAccount: () => void;
  navigateAway?: (url: string) => void;
};

const failureMessage = (error: Error) => {
  if (error instanceof UntrustedRedirectError) return error.message;
  if (isApiError(error) && (error.kind === "network" || error.kind === "timeout" || error.kind === "server")) return error.message;
  return "연결 정보를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.";
};

const copyFor = (request: PythonPracticeAuthorizationRequest | null, passwordChangeRequired: boolean, state: PythonPracticeConnectState, remainingSeconds?: number): ConnectCopy => {
  if (!request) return denialCopy("invalid-request");
  if (passwordChangeRequired) return denialCopy("password-change-required");
  switch (state.status) {
    case "denied": return denialCopy(state.reason, remainingSeconds);
    case "failed": return state.error instanceof UntrustedRedirectError ? untrustedRedirectCopy(state.error.message) : failedCopy(failureMessage(state.error));
    case "paused": return pausedCopy;
    default: return progressCopy;
  }
};

/** 429의 Retry-After 동안 남은 초. 기다릴 시간이 없거나 다른 상태면 undefined다. */
function useRetryCountdown(state: PythonPracticeConnectState) {
  const retryAfter = state.status === "denied" && state.reason === "rate-limited" ? state.retryAfterSeconds : undefined;
  const [remaining, setRemaining] = useState(retryAfter);
  useEffect(() => {
    setRemaining(retryAfter);
    if (!retryAfter) return;
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      const next = Math.max(0, retryAfter - Math.floor((Date.now() - startedAt) / 1000));
      setRemaining(next);
      if (next === 0) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [retryAfter, state]);
  return retryAfter === undefined ? undefined : remaining;
}

export function PythonPracticeConnectPage({ request, displayName, passwordChangeRequired, requester, onChangePassword, onSwitchAccount, navigateAway }: Props) {
  const { state, retry, isPending } = usePythonPracticeConnect(passwordChangeRequired ? null : requester, request, navigateAway);
  const remainingSeconds = useRetryCountdown(state);
  const copy = copyFor(request, passwordChangeRequired, state, remainingSeconds);
  const waiting = remainingSeconds !== undefined && remainingSeconds > 0;
  const busy = Boolean(request) && !passwordChangeRequired && (state.status === "idle" || isPending);
  const heading = useRef<HTMLHeadingElement>(null);

  // 상태가 바뀌면 제목으로 초점을 옮긴다. 제목이 본문을 설명으로 참조하므로 live 영역 없이 한 번만 읽힌다.
  useEffect(() => { heading.current?.focus(); }, [copy.title]);

  const renderAction = (action: ConnectAction, primary: boolean) => {
    const className = primary ? "primary-button" : "ghost-button";
    if (action === "campus") return <Link className={className} key={action} to="/">{actionLabels.campus}</Link>;
    const onClick = action === "retry" || action === "resume" ? () => void retry()
      : action === "change-password" ? onChangePassword
      : onSwitchAccount;
    const disabled = isPending || (action === "retry" && waiting);
    return <button className={className} disabled={disabled} key={action} onClick={onClick} type="button">{actionLabels[action]}</button>;
  };

  return (
    <main className={styles.shell}>
      <section aria-busy={busy || undefined} aria-labelledby="python-practice-connect-title" className={styles.panel} data-state={busy ? "progress" : state.status === "failed" ? "failed" : "notice"}>
        <header className={styles.brand}>
          <BrandMark className={styles.logo} decorative />
          <span>{brandFullName}</span>
        </header>
        <div className={styles.message}>
          {busy && <span aria-hidden="true" className={styles.spinner} />}
          <h1 aria-describedby="python-practice-connect-body" id="python-practice-connect-title" ref={heading} tabIndex={-1}>{copy.title}</h1>
          <p id="python-practice-connect-body">{copy.body}</p>
        </div>
        {!busy && (copy.primary || copy.secondary) && <div className={styles.actions}>
          {copy.primary && renderAction(copy.primary, true)}
          {copy.secondary && renderAction(copy.secondary, false)}
        </div>}
        {!busy && state.status === "failed" && <div className={styles.report}><ErrorReportCopy error={state.error} /></div>}
        {displayName && <p className={styles.account}><span>{displayName}</span> 계정으로 로그인했어요.</p>}
      </section>
    </main>
  );
}
