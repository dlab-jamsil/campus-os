import { useEffect, useMemo } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { parsePythonPracticeAuthorizationRequest } from "../entities/integration/python-practice-request";
import { SessionRestoreGate } from "../features/auth/SessionRestoreGate";
import { useSession } from "../features/auth/useSession";
import { LoginPage } from "../pages/auth/LoginPage";
import { PythonPracticeConnectPage } from "../pages/connect/PythonPracticeConnectPage";

/** 이 화면의 요청이 쿼리(state·challenge)를 담은 Referer를 보내지 않게 origin만 보내도록 바꾼다. */
function useOriginOnlyReferrer() {
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "referrer";
    meta.content = "origin";
    document.head.appendChild(meta);
    return () => meta.remove();
  }, []);
}

/**
 * PP 로그인 시작점이 보내는 캠퍼스 연결 화면. 직원 메뉴 셸과 업무 데이터를 띄우지 않는다.
 * 로그인하지 않았으면 같은 주소에서 로그인 화면을 보여 주고, 로그인하면 이어서 연결한다.
 */
export function PythonPracticeConnectApp() {
  useOriginOnlyReferrer();
  const location = useLocation();
  const navigate = useNavigate();
  const { account, login, logout, notice, phase, service } = useSession();
  const request = useMemo(() => parsePythonPracticeAuthorizationRequest(location.search), [location.search]);

  if (!request) return <PythonPracticeConnectPage displayName={null} onChangePassword={() => undefined} onSwitchAccount={() => undefined} passwordChangeRequired={false} request={null} requester={null} />;
  if (phase === "restoring") return <SessionRestoreGate />;
  if (!account || phase === "anonymous") return <LoginPage description="로그인하면 Python 연습으로 이동해요." notice={notice} onLogin={login} />;
  return <PythonPracticeConnectPage
    displayName={account.displayName}
    onChangePassword={() => navigate("/change-password")}
    onSwitchAccount={() => void logout()}
    passwordChangeRequired={phase === "password-change-required"}
    request={request}
    requester={phase === "authenticated" ? service : null}
  />;
}
