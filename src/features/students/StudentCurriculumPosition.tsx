import { currentNodes } from "../../entities/curriculum/current-nodes";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import type { CurriculumCourse, CurriculumPlacement } from "../../entities/curriculum/models";
import styles from "./StudentCurriculumPosition.module.css";

/** 학습 위치의 기준 화면. 학생 화면은 읽기만 하고 이곳으로 보낸다. */
export const placementPath = (studentId: string) => `/curriculum?view=placements&student=${encodeURIComponent(studentId)}`;

export type StudentCurriculumPositionSource = {
  courses: CurriculumCourse[] | null; boardLoading: boolean; boardError: Error | null;
  load: (studentId: string, signal?: AbortSignal) => Promise<CurriculumPlacement>;
};

type Props = {
  studentId: string;
  /** 배치 권한(관리자·학생 기록 담당 강사)이 있을 때만 전달한다. 없으면 기존 학습 단계만 읽기로 보여 준다. */
  source?: StudentCurriculumPositionSource;
  legacyStageLabel: string | null;
};

/** 학생의 현재 학습 위치를 읽기 전용으로 보여 주고, 바꾸는 일은 커리큘럼 학생 배치로 보낸다. */
export function StudentCurriculumPosition({ studentId, source, legacyStageLabel }: Props) {
  const load = source?.load;
  const [state, setState] = useState<{ studentId: string; placement: CurriculumPlacement | null; failed: boolean } | null>(null);
  useEffect(() => {
    if (!load) return;
    const controller = new AbortController();
    load(studentId, controller.signal)
      .then(placement => { if (!controller.signal.aborted) setState({ studentId, placement, failed: false }); })
      .catch(() => { if (!controller.signal.aborted) setState({ studentId, placement: null, failed: true }); });
    return () => controller.abort();
  }, [load, studentId]);

  if (!source) return <div className={styles.position}>
    <dl><div><dt>현재 단계</dt><dd>{legacyStageLabel ?? "미등록"}</dd></div></dl>
    <p className={styles.hint}>학습 위치는 관리자와 담당 강사가 커리큘럼 수강 현황에서 바꿉니다.</p>
  </div>;

  const current = state?.studentId === studentId ? state : null;
  const loading = source.boardLoading || (!current && !source.boardError);
  const title = (id: string | null) => id ? source.courses?.find(course => course.id === id)?.title ?? "게시본에 없는 과정" : null;
  const placement = current?.placement ?? null;
  const ids = currentNodes(placement);
  const course = source.courses?.find(item => item.id === placement?.currentNodeId);
  const stage = placement?.currentStageIndex != null ? course?.stages?.[placement.currentStageIndex]?.name : null;
  return <div className={styles.position} aria-busy={loading}>
    {loading ? <p className={styles.hint} role="status">학습 위치를 불러오는 중입니다.</p>
      : source.boardError || current?.failed ? <p className={styles.hint} role="alert">학습 위치를 불러오지 못했습니다. 수강 현황에서 확인해 주세요.</p>
      : !source.courses ? <p className={styles.hint}>아직 게시된 커리큘럼이 없습니다.</p>
      : <dl>
        <div><dt>현재 과정</dt><dd>{ids.map(id => [title(id), id === course?.id && stage].filter(Boolean).join(" · ")).join(", ") || "미배치"}</dd></div>
        <div><dt>다음 과정</dt><dd>{title(ids.some(id => id === placement?.nextNodeId) ? null : placement?.nextNodeId ?? null) ?? "미지정"}</dd></div>
      </dl>}
    <Link className={styles.link} to={placementPath(studentId)}>수강 현황에서 위치 바꾸기</Link>
  </div>;
}
