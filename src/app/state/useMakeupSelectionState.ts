import { getTodayAttendance } from "../../entities/attendance/api/attendance-repository";
import { useMemo } from "react";
import type { AttendanceRequester } from "../../entities/attendance/api/attendance-repository";
import type { MakeupSelectionActions } from "../../entities/attendance/makeup-selection";
import { cancelMakeup, directMakeup, excludeCandidate, getCandidateHistory, getCandidates, registerMakeup, shareCandidates } from "../../entities/attendance/api/makeup-selection-repository";
import { getSchedule } from "../../entities/schedule/api/schedule-repository";

export function useMakeupSelectionState(requester: AttendanceRequester | null, onChanged: () => void): MakeupSelectionActions {
  return useMemo(() => {
    const authorized = () => {
      if (!requester) throw new Error("보강 관리 권한이 없습니다. 학원 관리자에게 담당 수업과 출결 권한을 확인해 주세요.");
      return requester;
    };
    return {
      candidates: (id) => getCandidates(authorized(), id),
      history: (id) => getCandidateHistory(authorized(), id),
      exclude: async (id, session, excluded, reason, version) => { const result = await excludeCandidate(authorized(), id, session, excluded, reason, version); onChanged(); return result; },
      share: async (id, notice, version, slotKeys) => { const result = await shareCandidates(authorized(), id, notice, version, slotKeys); onChanged(); return result; },
      register: async (id, input, version) => { await registerMakeup(authorized(), id, input, version); onChanged(); },
      direct: async (input) => { await directMakeup(authorized(), input); onChanged(); },
      cancel: async (id, reason, version) => { await cancelMakeup(authorized(), id, reason, version); onChanged(); },
      attendance: async (date) => (await getTodayAttendance(authorized(), { date })).rows,
      sessions: async (date) => (await getSchedule(authorized(), { from: date, to: date, scope: "campus" })).sessions,
    };
  }, [requester, onChanged]);
}
