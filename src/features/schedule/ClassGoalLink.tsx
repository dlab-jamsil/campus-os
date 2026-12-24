import { Target } from "lucide-react";
import { createContext, useContext } from "react";
import { Link } from "react-router-dom";
import type { ScheduleSession } from "../../entities/schedule/api/schedule-mapper";

type ClassGoalEntry = {
  /** 학기 학습 목표 화면 주소. 담당 강사·관리자가 볼 수 있는 정규 수업만 주소를 돌려준다. */
  href: (session: ScheduleSession) => string | null;
  /** 목표 화면이 열려 있는 동안 시간표는 숨긴 채 상태를 유지한다. 그동안 회차 상세 창은 그리지 않는다. */
  suspended: boolean;
};

export const ClassGoalLinkContext = createContext<ClassGoalEntry | null>(null);

export const useClassGoalSuspended = () => useContext(ClassGoalLinkContext)?.suspended ?? false;

export function ClassGoalLink({ session, className = "ghost-button" }: { session: ScheduleSession; className?: string }) {
  const href = useContext(ClassGoalLinkContext)?.href(session);
  if (!href || session.type !== "regular") return null;
  return <Link className={className} to={href} data-class-goal-link={session.classId}><Target aria-hidden="true" size={16} />학기 학습 목표</Link>;
}
