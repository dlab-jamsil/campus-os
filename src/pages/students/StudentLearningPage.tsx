import { AssessmentPanel } from "../../features/student-learning/AssessmentPanel";
import { ChevronLeft } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import type { StudentLearning, StudentLearningAccess } from "../../entities/lesson/student-learning";
import { LearningSummary } from "../../features/student-learning/LearningSummary";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { SegmentedControl } from "../../shared/ui/SegmentedControl";
import styles from "./StudentLearningPage.module.css";

type Props = { canAssess: boolean; studentId: number; access: StudentLearningAccess | null };

export default function StudentLearningPage({ studentId, access, canAssess }: Props) {
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const origin = state?.progress?.collectionId ?? params.get("collectionId");
  const progress = params.get("from") === "progress" && /^[1-9]\d*$/.test(origin);
  const profile = params.get("from") === "profile";
  const back = progress ? `/lessons?collection=${origin}&tab=learning` : `/students?student=${studentId}&${profile ? "view=profile" : "tab=learning"}`;
  const scope = params.get("collectionId") ?? "";
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{ scope: string; data?: StudentLearning; error?: Error }>();
  const changeScope = (value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set("collectionId", value); else next.delete("collectionId");
    setParams(next, { replace: true, state: state ?? (progress ? { progress: { collectionId: origin, studentId: String(studentId) } } : null) });
  };
  useEffect(() => {
    if (!access) return;
    const controller = new AbortController();
    void access.summary(studentId, scope ? Number(scope) : null, controller.signal)
      .then(data => { if (!controller.signal.aborted) setResult({ scope, data }); })
      .catch(error => { if (!controller.signal.aborted) setResult({ scope, error }); });
    return () => controller.abort();
  }, [access, studentId, scope, retry]);
  if (!access) return <p role="alert">학습 현황은 교안 관리 권한이 있어야 볼 수 있습니다.</p>;
  const current = scope === result?.scope ? result : null;
  const data = current?.data;
  const options = [{ value: "", label: "전체 교안" }, ...(result?.data?.collections ?? []).map(c => ({ value: String(c.collectionId), label: c.title }))];
  return <section className={styles.page}>
    <Link to={back} state={progress ? state : null} className="ghost-button" replace><ChevronLeft size={16} aria-hidden="true" />{progress ? "진도표로" : "학생 상세로"}</Link>
    {result?.data && <header className={styles.header}>
      <h2>{result.data.studentName}</h2>
      <SegmentedControl ariaLabel="학습 범위" value={scope} options={options} onChange={changeScope} />
    </header>}
    <AsyncStateNotice isLoading={!current} isPending={false} error={current?.error ?? null} onRetry={() => { setResult(undefined); setRetry(value => value + 1); }} />
    {current?.error && scope && <button type="button" className="ghost-button" onClick={() => changeScope("")}>전체 교안 보기</button>}
    {canAssess && data && !scope && data.collections.length > 0 && <small>교안을 선택하면 학습 목표별 평가를 볼 수 있습니다.</small>}
    {canAssess && data && scope && <AssessmentPanel key={studentId + ":" + scope} studentId={studentId} collectionId={Number(scope)} access={access} />}
    {data && <LearningSummary key={scope} data={data} access={access} />}
  </section>;
}
