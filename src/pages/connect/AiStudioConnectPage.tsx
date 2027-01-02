import { StudioLearners } from "./StudioLearners";
import { sharedStudentLogin } from "../../features/auth/useSession";
import { useState } from "react";
import { Link } from "react-router-dom";
import type { PythonPracticeRequester } from "../../entities/integration/api/python-practice-repository";
import type { PythonPracticeAuthorizationRequest, PythonPracticeDenial } from "../../entities/integration/models";
import { usePythonPracticeConnect } from "../../features/integration/usePythonPracticeConnect";
import { brandFullName } from "../../shared/config/brand";
import { BrandMark } from "../../shared/ui/BrandMark";
import styles from "./PythonPracticeConnectPage.module.css";

const messages: Record<PythonPracticeDenial, string> = {
  "invalid-request": "AI Studio에서 캠퍼스 계정 연결을 다시 시작해 주세요.",
  "role-not-allowed": "학생, 강사 또는 관리자 계정으로 로그인해 주세요.",
  "campus-not-allowed": "아직 이 캠퍼스에서는 AI Studio를 이용할 수 없어요.",
  "password-change-required": "캠퍼스에서 비밀번호를 바꾼 뒤 다시 시작해 주세요.",
  "disabled": "아직 AI Studio 연결이 열리지 않았어요.",
  "rate-limited": "요청이 많아요. 잠시 후 다시 시도해 주세요.",
};

type Props = {
  request: PythonPracticeAuthorizationRequest | null;
  requester: PythonPracticeRequester | null;
  teacher?: boolean;
  displayName?: string;
  onSwitchAccount?: () => void;
};

export function AiStudioConnectPage({ request, requester, teacher, displayName, onSwitchAccount }: Props) {
  const [confirmed, setConfirmed] = useState(!teacher && sharedStudentLogin && !!request);
  const { state, retry, isPending } = usePythonPracticeConnect(confirmed ? requester : null, request);
  const reason = !request ? "invalid-request" : state.status === "denied" ? state.reason : null;
  const busy = isPending || (confirmed && state.status === "idle");
  const canRetry = state.status === "failed" || state.status === "paused" || reason === "rate-limited";
  const message = reason ? messages[reason] : busy ? "AI Studio로 이동하고 있어요."
    : state.status === "failed" ? "연결하지 못했어요. 다시 시도해 주세요."
    : teacher ? "학생 기록을 확인하거나 교안을 미리 볼 수 있어요." : "내 이름이 맞는지 확인해 주세요. 다른 사람의 이름이면 계정을 바꿔 주세요.";
  return <main className={styles.shell}>
    <section className={styles.panel} aria-busy={busy}>
      <header className={styles.brand}><BrandMark className={styles.logo} decorative /><span>{brandFullName}</span></header>
      <div className={styles.message}>
        <h1>{displayName ? displayName + " 님" : "AI Studio 연결"}</h1>
        <p role="status">{message}</p>
      </div>
      {!busy && <div className={styles.actions}>
        {requester && (!reason || canRetry) && <button className="primary-button" type="button" onClick={() => confirmed ? void retry() : setConfirmed(true)}>{canRetry ? "다시 연결하기" : teacher ? "교안 미리보기" : "AI Studio 시작하기"}</button>}
        {onSwitchAccount && <button className="ghost-button" type="button" onClick={onSwitchAccount}>다른 계정으로 로그인</button>}
        {reason && <Link className="ghost-button" to="/">캠퍼스로 돌아가기</Link>}
      </div>}
      {teacher && requester && !confirmed && <StudioLearners requester={requester} />}
    </section>
  </main>;
}
