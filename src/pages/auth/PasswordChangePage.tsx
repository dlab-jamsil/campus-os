import { useEffect, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import type { ChangePasswordInput } from "../../entities/account/api/current-account-repository";
import { isApiError } from "../../shared/api/api-error";
import styles from "./PasswordChangePage.module.css";
import { brand } from "../../shared/config/brand";
import { BrandMark } from "../../shared/ui/BrandMark";

const PASSWORD_PATTERN = /^[\x21-\x7E]{5,72}$/;

const requestErrorMessage = (error: unknown) => {
  if (!isApiError(error)) return "비밀번호를 변경하지 못했습니다. 잠시 후 다시 시도해 주세요.";
  const details = error.details;
  const code = details && typeof details === "object" && "code" in details ? details.code : null;
  if (code === "PASSWORD_REUSE_NOT_ALLOWED") return "이전 비밀번호와 다른 비밀번호를 입력해 주세요.";
  if (code === "CURRENT_PASSWORD_INVALID") return "현재 비밀번호를 확인해 주세요.";
  if (error.kind === "validation") return "입력한 비밀번호 조건을 확인해 주세요.";
  if (error.kind === "unauthorized") return "로그인이 만료되었습니다. 다시 로그인해 주세요.";
  if (error.kind === "forbidden") return "비밀번호 변경이 필요한 계정인지 다시 확인해 주세요.";
  return "비밀번호 변경 서버에 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.";
};

export function PasswordChangePage({ displayName, onChangePassword, onLogout, required = true, onCancel, keepLocation = false }: {
  displayName: string;
  /** 현재 주소에 머문다. 연결 화면처럼 변경 후 다시 로그인해 같은 주소로 이어 가야 할 때 쓴다. */
  keepLocation?: boolean;
  required?: boolean;
  onCancel?: () => void;
  onChangePassword: (input: ChangePasswordInput) => Promise<void>;
  onLogout: () => Promise<void>;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!keepLocation && location.pathname !== "/change-password") navigate("/change-password", { replace: true });
  }, [keepLocation, location.pathname, navigate]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!PASSWORD_PATTERN.test(newPassword)) {
      setError("새 비밀번호는 공백 없는 영문, 숫자, 기호로 5~72자를 입력해 주세요.");
      return;
    }
    if (currentPassword === newPassword) {
      setError("현재 비밀번호와 다른 비밀번호를 입력해 주세요.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("새 비밀번호가 서로 일치하지 않습니다.");
      return;
    }
    setError("");
    setIsSubmitting(true);
    try {
      await onChangePassword(required ? { newPassword } : { currentPassword, newPassword });
    } catch (cause) {
      setError(requestErrorMessage(cause));
    } finally {
      setIsSubmitting(false);
    }
  };

  return <main className={styles.shell}>
    <section className={styles.brandPanel}>
      <BrandMark className={styles.logo} />
      <div><strong>{brand.name}</strong>{brand.campusName && <span>{brand.campusName}</span>}</div>
    </section>
    <section className={styles.formPanel}>
      <form className={styles.form} onSubmit={submit}>
        <header><h1>{required ? "새 비밀번호 설정" : "비밀번호 변경"}</h1><p>{required ? `${displayName}님, 임시 비밀번호를 본인만 아는 비밀번호로 변경해 주세요.` : `${displayName}님, 변경하면 모든 기기에서 다시 로그인해야 합니다.`}</p></header>
        {!required && <label><span>현재 비밀번호</span><input autoComplete="current-password" autoFocus maxLength={72} onChange={(event) => setCurrentPassword(event.target.value)} type="password" value={currentPassword} /></label>}
        <label><span>새 비밀번호</span><input autoFocus={required} aria-describedby="password-rule" autoComplete="new-password" maxLength={72} onChange={(event) => setNewPassword(event.target.value)} type="password" value={newPassword} /></label>
        <p className={styles.rule} id="password-rule">5자 이상 72자 이하 · 공백 없는 영문, 숫자, 기호 (숫자만 사용 가능)</p>
        <label><span>새 비밀번호 확인</span><input autoComplete="new-password" maxLength={72} onChange={(event) => setConfirmPassword(event.target.value)} type="password" value={confirmPassword} /></label>
        {error && <p className={styles.error} role="alert">{error}</p>}
        <button className={styles.submit} disabled={isSubmitting || (!required && !currentPassword) || !newPassword || !confirmPassword} type="submit">{isSubmitting ? "변경 중" : "비밀번호 변경"}</button>
        {required ? <button className={styles.logout} disabled={isSubmitting} onClick={() => void onLogout()} type="button">다른 계정으로 로그인</button> : <button className={styles.logout} disabled={isSubmitting} onClick={onCancel} type="button">취소</button>}
      </form>
    </section>
  </main>;
}
