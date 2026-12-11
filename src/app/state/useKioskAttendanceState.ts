import {
  checkInKioskCandidate,
  lookupKioskGuardians,
  resolveKioskGuardian,
  type AttendanceRequester,
} from "../../entities/attendance/api/attendance-repository";
import { useAsyncCommand } from "./async-command";

export function useKioskAttendanceState(requester: AttendanceRequester | null) {
  const lookup = useAsyncCommand(async (phoneLastFour: string) => {
    if (!requester) throw new Error("출결 API에 연결된 계정에서만 사용할 수 있습니다.");
    return lookupKioskGuardians(requester, phoneLastFour);
  });
  const resolveGuardian = useAsyncCommand(async (token: string) => {
    if (!requester) throw new Error("출결 API에 연결된 계정에서만 사용할 수 있습니다.");
    return resolveKioskGuardian(requester, token);
  });
  const checkIn = useAsyncCommand(async (token: string) => {
    if (!requester) throw new Error("출결 API에 연결된 계정에서만 사용할 수 있습니다.");
    return checkInKioskCandidate(requester, token);
  });
  return { lookup, resolveGuardian, checkIn };
}
