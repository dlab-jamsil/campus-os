import { useEffect, useRef, useState, type FormEvent } from "react";
import type { LoginRequestDto } from "../../entities/session/api/auth-dto";
import { demoAccounts, demoLoginEnabled } from "../../entities/session/accounts";
import { isApiError } from "../../shared/api/api-error";
import styles from "./LoginPage.module.css";
import { brand } from "../../shared/config/brand";
import { BrandMark } from "../../shared/ui/BrandMark";

const SAVED_LOGIN_ID_KEY = "campus-os.login.saved-id";

type LoginPageProps = {
  /** 제목 아래 안내. 다른 서비스로 이어지는 로그인처럼 다음 화면을 알려야 할 때만 바꾼다. */
  description?: string;
  notice?: string;
  onLogin: (credentials: LoginRequestDto) => Promise<void>;
};

export function LoginPage({ description = "등록된 계정으로 접속하세요.", notice, onLogin }: LoginPageProps) {
  const savedLoginId = window.localStorage.getItem(SAVED_LOGIN_ID_KEY) ?? "";
  const [loginId, setLoginId] = useState(savedLoginId);
  const [password, setPassword] = useState("");
  const [remember, setRemember] = useState(Boolean(savedLoginId));
  const [loginError, setLoginError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isWaiting, setIsWaiting] = useState(false);
  const submitting = useRef(false);

  useEffect(() => {
    if (!isSubmitting) { setIsWaiting(false); return; }
    const timer = window.setTimeout(() => setIsWaiting(true), 8_000);
    return () => window.clearTimeout(timer);
  }, [isSubmitting]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting.current) return;
    submitting.current = true;
    setLoginError("");
    setIsSubmitting(true);
    try {
      await onLogin({ loginId: loginId.trim(), password });
      if (remember) window.localStorage.setItem(SAVED_LOGIN_ID_KEY, loginId.trim());
      else window.localStorage.removeItem(SAVED_LOGIN_ID_KEY);
    } catch (error) {
      if (isApiError(error) && error.kind === "unauthorized") {
        const { details } = error;
        const locked = typeof details === "object" && details !== null && "code" in details && details.code === "ACCOUNT_LOCKED";
        setLoginError(locked ? "계정이 잠겼습니다. 학원에 잠금 해제를 요청해 주세요." : "아이디 또는 비밀번호를 확인해 주세요.");
      } else if (isApiError(error) && error.kind === "forbidden") {
        setLoginError("계정 권한을 확인할 수 없습니다. 캠퍼스 관리자에게 문의해 주세요.");
      } else if (isApiError(error) && error.kind === "timeout") {
        setLoginError("서버 응답이 늦어 로그인을 완료하지 못했습니다. 잠시 후 다시 로그인해 주세요.");
      } else if (isApiError(error) && error.status === 429) {
        setLoginError("로그인 요청이 많습니다. 잠시 기다린 뒤 다시 로그인해 주세요.");
      } else {
        setLoginError("로그인 서버에 연결하지 못했습니다. 인터넷 연결을 확인한 뒤 다시 로그인해 주세요.");
      }
    } finally {
      setIsSubmitting(false);
      submitting.current = false;
    }
  };

  return (
    <main className={styles.shell}>
      <section className={styles.brandPanel}>
        <BrandMark className={styles.logo} />
        <div><strong>{brand.name}</strong>{brand.campusName && <span>{brand.campusName}</span>}</div>
      </section>
      <section className={styles.formPanel}>
        <form className={styles.form} onSubmit={submit}>
          <header><h1>로그인</h1><p>{description}</p></header>
          <label><span>아이디</span><input autoCapitalize="none" autoComplete="username" autoFocus disabled={isSubmitting} onChange={(event) => setLoginId(event.target.value)} placeholder="아이디" spellCheck={false} value={loginId} /></label>
          <label><span>비밀번호</span><input autoComplete="current-password" disabled={isSubmitting} onChange={(event) => setPassword(event.target.value)} placeholder="비밀번호" type="password" value={password} /></label>
          <label className={styles.remember}><input checked={remember} onChange={(event) => setRemember(event.target.checked)} type="checkbox" /><span>아이디 저장</span></label>
          <button className={styles.submit} disabled={isSubmitting || !loginId.trim() || !password} type="submit">{isSubmitting ? "로그인 중…" : loginError ? "다시 로그인" : "로그인"}</button>
          {isWaiting && <p className={styles.waiting} role="status">서버 응답을 기다리고 있습니다. 처음 연결할 때는 시간이 걸릴 수 있습니다.</p>}
          {(loginError || notice) && <p className={styles.error} role="alert">{loginError || notice}</p>}
          {demoLoginEnabled && <div className={styles.sampleAccounts}><span>개발용 계정</span><div>{demoAccounts.map((account) => <button disabled={isSubmitting} key={account.loginId} onClick={() => { setLoginId(account.loginId); setPassword(account.password); }} type="button">{account.label}</button>)}</div></div>}
          <p className={styles.support}>계정 발급과 비밀번호 초기화는 캠퍼스 관리자에게 문의하세요.</p>
        </form>
      </section>
    </main>
  );
}
