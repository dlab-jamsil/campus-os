import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { parsePythonPracticeAuthorizationRequest } from "../entities/integration/python-practice-request";
import { SessionRestoreGate } from "../features/auth/SessionRestoreGate";
import { useSession } from "../features/auth/useSession";
import { LoginPage } from "../pages/auth/LoginPage";
import { PasswordChangePage } from "../pages/auth/PasswordChangePage";
import { PythonPracticeConnectPage } from "../pages/connect/PythonPracticeConnectPage";

/**
 * PP 로그인 시작점이 보내는 캠퍼스 연결 화면. 직원 메뉴 셸과 업무 데이터를 띄우지 않는다.
 * 로그인하지 않았으면 같은 주소에서 로그인 화면을 보여 주고, 로그인하면 이어서 연결한다.
 * 임시 비밀번호도 같은 주소에서 바꾸고, 다시 로그인하면 이어서 연결한다.
 */
export function PythonPracticeConnectApp() {
  const location = useLocation();
  const { account, changePassword, login, logout, notice, phase, service } = useSession();
  const [changingPassword, setChangingPassword] = useState(false);
  useEffect(() => { if (phase === "anonymous") setChangingPassword(false); }, [phase]);
  const request = useMemo(() => parsePythonPracticeAuthorizationRequest(location.search), [location.search]);

  if (!request) return <PythonPracticeConnectPage displayName={null} onChangePassword={() => undefined} onSwitchAccount={() => undefined} passwordChangeRequired={false} request={null} requester={null} />;
  if (phase === "restoring") return <SessionRestoreGate />;
  if (!account || phase === "anonymous") return <LoginPage description="로그인하면 Python 연습으로 이동해요." notice={notice} onLogin={login} />;
  if (changingPassword) return <PasswordChangePage displayName={account.displayName} keepLocation onChangePassword={changePassword} onLogout={() => logout()} />;
  return <PythonPracticeConnectPage
    displayName={account.displayName}
    onChangePassword={() => setChangingPassword(true)}
    onSwitchAccount={() => void logout()}
    passwordChangeRequired={phase === "password-change-required"}
    request={request}
    requester={phase === "authenticated" ? service : null}
  />;
}
