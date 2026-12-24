import { Target } from "lucide-react";
import { createContext, useContext } from "react";
import { Link } from "react-router-dom";
import type { ScheduleSession } from "../../entities/schedule/api/schedule-mapper";

/** 학기 학습 목표 화면 주소. 담당 강사·관리자가 볼 수 있는 정규 수업만 주소를 돌려준다. */
export const ClassGoalLinkContext = createContext<((session: ScheduleSession) => string | null) | null>(null);

export function ClassGoalLink({ session, className = "ghost-button" }: { session: ScheduleSession; className?: string }) {
  const href = useContext(ClassGoalLinkContext)?.(session);
  if (!href || session.type !== "regular") return null;
  return <Link className={className} to={href}><Target aria-hidden="true" size={16} />학기 학습 목표</Link>;
}
