import { useCallback, useEffect, useState } from "react";
import type { TeacherPermissions } from "../../entities/models";
import { changeInstructorClasses, changeInstructorStatus, createInstructor, getInstructorClassCandidates, getInstructorProfile, getInstructors, replaceInstructorCapabilities, updateInstructorProfile, type InstructorAccount, type InstructorClassCandidate, type InstructorProfile, type InstructorRequester } from "../../entities/teacher/api/instructor-repository";
import type { AccountCapability } from "../../entities/session/api/auth-mapper";
import { isApiError } from "../../shared/api/api-error";
import { deleteAccount } from "../../entities/account/api/account-deletion-repository";
import { useAsyncCommand } from "./async-command";

const permissionCapabilities: Record<keyof TeacherPermissions, AccountCapability> = {
  attendanceManage: "attendance-manage", studentRecords: "student-records", feedbackWrite: "feedback-write",
  studentAccountCreate: "student-account-create", scheduleEdit: "schedule-edit", materialsEdit: "materials-edit",
};
const permissionsFor = (instructor: InstructorAccount): TeacherPermissions => ({
  attendanceManage: instructor.capabilities.includes("attendance-manage"),
  studentRecords: instructor.capabilities.includes("student-records"),
  feedbackWrite: instructor.capabilities.includes("feedback-write"),
  studentAccountCreate: instructor.capabilities.includes("student-account-create"),
  scheduleEdit: instructor.capabilities.includes("schedule-edit"),
  materialsEdit: instructor.capabilities.includes("materials-edit"),
});

type InstructorDetailState = {
  profile: InstructorProfile | null;
  classes: InstructorClassCandidate[] | null;
  profileError: Error | null;
  classesError: Error | null;
  profileLoading: boolean;
  classesLoading: boolean;
};

const emptyDetail = (): InstructorDetailState => ({
  profile: null,
  classes: null,
  profileError: null,
  classesError: null,
  profileLoading: false,
  classesLoading: false,
});

export function useTeacherState(onNotify: (message: string) => void, requester: InstructorRequester | null) {
  const [permissions, setPermissions] = useState<Record<string, TeacherPermissions>>({});
  const [instructors, setInstructors] = useState<InstructorAccount[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [details, setDetails] = useState<Record<string, InstructorDetailState>>({});

  useEffect(() => {
    if (!requester) { setInstructors([]); setPermissions({}); setError(null); setIsLoading(false); return; }
    const controller = new AbortController();
    setIsLoading(true); setError(null);
    getInstructors(requester)
      .then((items) => { if (!controller.signal.aborted) { setInstructors(items); setPermissions(Object.fromEntries(items.map((item) => [item.id, permissionsFor(item)]))); } })
      .catch((cause: unknown) => {
        if (isApiError(cause) && cause.kind === "aborted") return;
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause : new Error("강사 목록을 불러오지 못했습니다."));
      })
      .finally(() => { if (!controller.signal.aborted) setIsLoading(false); });
    return () => controller.abort();
  }, [requester, retryKey]);

  const loadDetail = useCallback(async (instructorId: string) => {
    if (!requester) return;
    setDetails((current) => ({ ...current, [instructorId]: { ...(current[instructorId] ?? emptyDetail()), profileError: null, classesError: null, profileLoading: true, classesLoading: true } }));
    const [profileResult, classesResult] = await Promise.allSettled([
      getInstructorProfile(requester, instructorId),
      getInstructorClassCandidates(requester, instructorId),
    ]);
    setDetails((current) => ({
      ...current,
      [instructorId]: {
        ...(current[instructorId] ?? emptyDetail()),
        profile: profileResult.status === "fulfilled" ? profileResult.value : current[instructorId]?.profile ?? null,
        classes: classesResult.status === "fulfilled" ? classesResult.value : current[instructorId]?.classes ?? null,
        profileError: profileResult.status === "rejected" ? (profileResult.reason instanceof Error ? profileResult.reason : new Error("강사 프로필을 불러오지 못했습니다.")) : null,
        classesError: classesResult.status === "rejected" ? (classesResult.reason instanceof Error ? classesResult.reason : new Error("담당 반을 불러오지 못했습니다.")) : null,
        profileLoading: false,
        classesLoading: false,
      },
    }));
  }, [requester]);

  const retryDetailPart = useCallback(async (instructorId: string, part: "profile" | "classes") => {
    if (!requester) return;
    const loadingKey = part === "profile" ? "profileLoading" : "classesLoading";
    const errorKey = part === "profile" ? "profileError" : "classesError";
    setDetails((current) => ({ ...current, [instructorId]: { ...(current[instructorId] ?? emptyDetail()), [loadingKey]: true, [errorKey]: null } }));
    try {
      const result = part === "profile" ? await getInstructorProfile(requester, instructorId) : await getInstructorClassCandidates(requester, instructorId);
      setDetails((current) => ({ ...current, [instructorId]: { ...(current[instructorId] ?? emptyDetail()), [part]: result, [loadingKey]: false, [errorKey]: null } }));
    } catch (cause) {
      setDetails((current) => ({ ...current, [instructorId]: { ...(current[instructorId] ?? emptyDetail()), [loadingKey]: false, [errorKey]: cause instanceof Error ? cause : new Error(part === "profile" ? "강사 프로필을 불러오지 못했습니다." : "담당 반을 불러오지 못했습니다.") } }));
    }
  }, [requester]);

  const applyInstructors = (items: InstructorAccount[]) => {
    setInstructors(items);
    setPermissions(Object.fromEntries(items.map((item) => [item.id, permissionsFor(item)])));
  };

  const create = useAsyncCommand(async (input: { loginId: string; displayName: string }) => {
    if (!requester) throw new Error("강사 계정 API에 연결되어 있지 않습니다.");
    const issued = await createInstructor(requester, input);
    applyInstructors([...instructors, issued.account].sort((left, right) => left.displayName.localeCompare(right.displayName, "ko")));
    try { applyInstructors(await getInstructors(requester)); }
    catch { onNotify("강사 계정은 생성했습니다. 임시 비밀번호를 전달하고 목록은 나중에 다시 확인해 주세요."); }
    return issued;
  });

  const setStatus = useAsyncCommand(async ({ instructorId, active }: { instructorId: string; active: boolean }) => {
    if (!requester) throw new Error("강사 계정 API에 연결되어 있지 않습니다.");
    const target = instructors.find((item) => item.id === instructorId);
    if (!target) throw new Error("변경할 강사 계정을 찾을 수 없습니다.");
    const saved = await changeInstructorStatus(requester, target, active);
    applyInstructors(instructors.map((item) => item.id === saved.id ? saved : item));
    if (!active) setDetails((current) => Object.fromEntries(Object.entries(current).filter(([id]) => id !== instructorId)));
    onNotify(`${saved.displayName} 강사 계정을 ${active ? "다시 활성화했습니다" : "비활성화했습니다"}.`);
  });

  const remove = useAsyncCommand(async ({ accountId, version }: { accountId: string; version: number }) => {
    if (!requester) throw new Error("강사 계정 API에 연결되어 있지 않습니다.");
    const target = instructors.find((item) => item.id === accountId);
    try { await deleteAccount(requester, { accountId, version }); }
    catch (cause) {
      // 다른 관리자가 먼저 바꾸거나 지웠다면 최신 목록으로 맞춘 뒤 실패를 그대로 알린다.
      if (isApiError(cause) && [404, 409].includes(cause.status ?? 0)) { try { applyInstructors(await getInstructors(requester)); } catch { /* 목록 갱신 실패는 원래 오류 안내를 유지한다. */ } }
      throw cause;
    }
    applyInstructors(instructors.filter((item) => item.id !== accountId));
    setDetails((current) => Object.fromEntries(Object.entries(current).filter(([id]) => id !== accountId)));
    try { applyInstructors(await getInstructors(requester)); } catch { /* 삭제는 끝났으므로 목록은 다음 조회에서 맞춘다. */ }
    onNotify(`${target?.displayName ?? "강사"} 계정을 삭제했습니다. 기존 로그인은 모두 만료됩니다.`);
  });

  const setPermission = useAsyncCommand(async ({ instructorId, permission, enabled }: { instructorId: string; permission: keyof TeacherPermissions; enabled: boolean }) => {
    if (!requester) {
      throw new Error("강사 권한 API에 연결되어 있지 않습니다.");
    }
    const target = instructors.find((item) => item.id === instructorId);
    if (!target) throw new Error("변경할 강사 계정을 찾을 수 없습니다.");
    const capability = permissionCapabilities[permission];
    const next = enabled ? [...new Set([...target.capabilities, capability])] : target.capabilities.filter((item) => item !== capability);
    const saved = await replaceInstructorCapabilities(requester, instructorId, next);
    const savedRows = instructors.map((item) => item.id === instructorId ? saved : item);
    setInstructors(savedRows);
    setPermissions(Object.fromEntries(savedRows.map((item) => [item.id, permissionsFor(item)])));
    // The PUT response is DB-authoritative. A later list refresh may add concurrent server changes.
    let latest: InstructorAccount[];
    try { latest = await getInstructors(requester); }
    catch {
      onNotify(`${saved.displayName} 강사 권한은 저장했습니다. 전체 강사 목록은 나중에 다시 확인해 주세요.`);
      throw new Error("권한은 저장되었지만 전체 강사 목록을 다시 확인하지 못했습니다. 저장된 권한은 화면에 반영했습니다.");
    }
    setInstructors(latest);
    setPermissions(Object.fromEntries(latest.map((item) => [item.id, permissionsFor(item)])));
    const refreshed = latest.find((item) => item.id === instructorId);
    onNotify(`${refreshed?.displayName ?? saved.displayName} 강사 권한을 저장했습니다.`);
  });
  const saveProfile = useAsyncCommand(async ({ instructorId, profile }: { instructorId: string; profile: InstructorProfile }) => {
    if (!requester) throw new Error("강사 프로필 API에 연결되어 있지 않습니다.");
    const saved = await updateInstructorProfile(requester, instructorId, profile);
    setDetails((current) => current[instructorId]
      ? { ...current, [instructorId]: { ...current[instructorId], profile: saved } }
      : current);
    onNotify(`${saved.displayName} 강사 프로필을 저장했습니다.`);
  });
  const saveClasses = useAsyncCommand(async ({ instructorId, selectedClassIds }: { instructorId: string; selectedClassIds: string[] }) => {
    if (!requester) throw new Error("강사 담당 반 API에 연결되어 있지 않습니다.");
    const current = details[instructorId];
    if (!current?.classes) throw new Error("강사 담당 반 정보를 먼저 불러와 주세요.");
    const selected = new Set(selectedClassIds);
    const changes = current.classes
      .filter((item) => (item.instructorId === instructorId) !== selected.has(item.id))
      .map((item) => ({ classId: item.id, assigned: selected.has(item.id), version: item.version }));
    if (changes.length === 0) {
      onNotify("변경된 담당 반이 없습니다.");
      return;
    }
    const classes = await changeInstructorClasses(requester, instructorId, changes);
    setDetails((rows) => rows[instructorId]
      ? { ...rows, [instructorId]: { ...rows[instructorId], classes } }
      : rows);
    onNotify("담당 반을 저장하고 강사 학생 범위를 갱신했습니다.");
  });
  return {
    query: {
      data: { instructors, permissions, details },
      isLoading,
      error,
      loadDetail,
      retryDetailPart,
      retry: () => setRetryKey((key) => key + 1),
    },
    commands: { create, setStatus, remove, setPermission, saveProfile, saveClasses },
  };
}
