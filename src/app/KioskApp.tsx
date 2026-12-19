import { useKioskNotices } from "./state/useKioskNotices";
import { useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { emptyAccountPermissions, getAccountPermissions } from "../entities/session/accounts";
import { SessionRestoreGate } from "../features/auth/SessionRestoreGate";
import { useSession } from "../features/auth/useSession";
import { LoginPage } from "../pages/auth/LoginPage";
import { PasswordChangePage } from "../pages/auth/PasswordChangePage";
import { KioskPage } from "../pages/attendance/KioskPage";
import { activateKioskMode, deactivateKioskMode } from "./kiosk-mode";
import { useKioskAttendanceState } from "./state/useKioskAttendanceState";

export function KioskApp() {
  const navigate = useNavigate();
  const { account, changePassword, login, logout, notice, phase, service } = useSession();
  const permissions = useMemo(() => account ? getAccountPermissions(account) : emptyAccountPermissions, [account]);
  const canUseKiosk = Boolean(account && account.role !== "student" && (account.role === "admin" || permissions.attendanceManage));
  const notices = useKioskNotices(phase === "authenticated" && canUseKiosk ? service : null);
  const commands = useKioskAttendanceState(phase === "authenticated" && canUseKiosk ? service : null);

  useEffect(() => {
    if (phase === "anonymous") deactivateKioskMode();
    if (phase === "authenticated" && canUseKiosk) activateKioskMode();
    if (phase === "authenticated" && account && !canUseKiosk) navigate("/dashboard", { replace: true });
  }, [account, canUseKiosk, navigate, phase]);

  if (phase === "restoring") return <SessionRestoreGate />;
  if (phase === "password-change-required" && account) {
    return <PasswordChangePage displayName={account.displayName} onChangePassword={changePassword} onLogout={() => logout().finally(() => navigate("/login", { replace: true }))} />;
  }
  if (!account) return <LoginPage notice={notice} onLogin={login} />;
  if (!canUseKiosk) return <SessionRestoreGate />;
  return <KioskPage notices={notices} isPending={commands.lookup.isPending || commands.resolveGuardian.isPending || commands.record.isPending} onRecord={commands.record.execute} onExit={() => { deactivateKioskMode(); return logout().finally(() => navigate("/login", { replace: true })); }} onLookup={commands.lookup.execute} onResolveGuardian={commands.resolveGuardian.execute} />;
}
