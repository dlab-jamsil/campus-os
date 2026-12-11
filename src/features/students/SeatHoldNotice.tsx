import { useEffect, useState } from "react";
import type { SeatHold, SeatHoldLoader } from "../../entities/student/api/student-lifecycle-repository";

export function SeatHoldNotice({ classId, from, to, load }: { classId: string; from: string; to: string; load: SeatHoldLoader }) {
  const [holds, setHolds] = useState<SeatHold[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setHolds([]); setError(false);
    if (!classId || !from || !to) return;
    setLoading(true);
    load(classId, from, to, controller.signal).then((result) => { if (!controller.signal.aborted) setHolds(result); })
      .catch(() => { if (!controller.signal.aborted) setError(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [classId, from, to, load, retry]);
  if (loading) return <p role="status">자리 유지 예약을 확인하고 있습니다.</p>;
  if (error) return <p role="status">자리 유지 예약을 확인하지 못했습니다. <button className="ghost-button" onClick={() => setRetry((n) => n + 1)} type="button">자리 유지 다시 확인</button></p>;
  return holds.length > 0 ? <p role="status">수강 기간에 자리 유지 예약 {holds.length}건이 있습니다. 기존 학생의 복귀 일정을 확인해 주세요. 배정은 계속할 수 있습니다.</p> : null;
}
