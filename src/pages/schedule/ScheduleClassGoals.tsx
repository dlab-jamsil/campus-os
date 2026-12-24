import { useEffect, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import type { ClassGoalTarget } from "../../entities/class-goal-plan/model/class-goal-plan";
import type { ScheduleSession } from "../../entities/schedule/api/schedule-mapper";
import type { AcademicSemester } from "../../entities/schedule/api/schedule-repository";
import { ClassGoalPlanView, type ClassGoalPlanViewProps } from "../../features/class-goal-plan/ClassGoalPlanView";

export type ScheduleClassGoalAccess = {
  /** 관리자는 모든 정규 수업, 강사는 담당 수업만. 서버가 같은 기준을 다시 검증한다. */
  canOpen: (session: ScheduleSession) => boolean;
  open: (target: ClassGoalTarget | null) => void;
  target: ClassGoalTarget | null;
  query: ClassGoalPlanViewProps["query"];
  retry: () => void;
  commands: { save: ClassGoalPlanViewProps["save"]; confirm: ClassGoalPlanViewProps["confirm"] };
};

/** 보던 시간표 보기(`view`, `columns` 등)를 그대로 두고 목표 대상만 더한다. 돌아갈 때는 대상만 지운다. */
export function classGoalSearch(classId: string, semesterId: string, current?: URLSearchParams) {
  const next = new URLSearchParams(current);
  next.set("goals", classId);
  next.set("semester", semesterId);
  return `?${next.toString()}`;
}

/** `/schedule?goals=<반>&semester=<학기>`. 권한이 없는 역할은 시간표로 되돌린다. */
export function ScheduleClassGoals({ access, sessions, semesters, selectedSemesterId }: {
  access: ScheduleClassGoalAccess | null;
  sessions: ScheduleSession[];
  semesters: AcademicSemester[];
  selectedSemesterId: string;
}) {
  const [params, setParams] = useSearchParams();
  const classId = params.get("goals") ?? "";
  const semesterId = params.get("semester") ?? selectedSemesterId;
  const valid = /^[1-9]\d*$/.test(classId) && /^[1-9]\d*$/.test(semesterId);
  const target = useMemo(() => valid ? { classId, semesterId } : null, [classId, semesterId, valid]);
  const open = access?.open;
  const leave = (replace = false) => {
    const next = new URLSearchParams(params);
    next.delete("goals"); next.delete("semester");
    setParams(next, { replace });
  };
  useEffect(() => {
    if (!open) return;
    open(target);
    return () => open(null);
  }, [open, target]);
  useEffect(() => { if (!access || !target) leave(true); });
  if (!access || !target) return null;
  const session = sessions.find(item => item.classId === classId && item.type === "regular");
  const semester = semesters.find(item => item.id === semesterId);
  const context = [session?.courseName, semester?.name].filter(Boolean).join(" · ");
  // 대상이 바뀐 직후 한 번은 이전 수업의 결과가 남아 있을 수 있어 대상이 맞을 때만 보여 준다.
  const ready = access.target?.classId === classId && access.target.semesterId === semesterId;
  return <ClassGoalPlanView target={target} className={session?.className} context={context || undefined}
    query={ready ? access.query : { ...access.query, isLoading: true }} onRetry={access.retry}
    save={access.commands.save} confirm={access.commands.confirm} onBack={() => leave()} />;
}
