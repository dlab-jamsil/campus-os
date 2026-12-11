import { getKoreaDateTimeParts } from "../../shared/lib/korea-date";
import { useCallback, useEffect, useRef, useState } from "react";
import type { ClassRoster } from "../../entities/schedule/api/student-assignment-repository";
import type { StudentAssignmentCommands } from "./StudentAssignmentDrawer";

export type MovingStudent = { studentId: string; name: string; classId: string };

export function useTimetableStudentMove(enabled: boolean, classIds: string[], rosterRevision: number, commands?: StudentAssignmentCommands) {
  const [rosters, setRosters] = useState<Record<string, ClassRoster>>({});
  const [selected, setSelected] = useState<MovingStudent | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const busy = useRef(false);
  const attempt = useRef({ signature: "", key: "" });
  const ids = classIds.join(",");
  const load = commands?.loadRoster.execute;
  useEffect(() => {
    let cancelled = false;
    setSelected(null);
    setRosters({});
    setError("");
    if (enabled && load) {
      Promise.all(ids.split(",").filter(Boolean).map(async (id) => [id, await load(id)] as const))
        .then((entries) => { if (!cancelled) setRosters((current) => ({ ...Object.fromEntries(entries), ...current })); })
        .catch(() => { if (!cancelled) setError("학생 명단을 불러오지 못했습니다. 다시 시도해 주세요."); });
    }
    return () => { cancelled = true; };
  }, [enabled, ids, load, revision, rosterRevision]);

  const move = async (targetClassId: string) => {
    if (!enabled || !commands || !selected || busy.current || selected.classId === targetClassId) return;
    busy.current = true;
    setPending(true);
    setError("");
    try {
      const [sourceRoster, targetRoster] = await Promise.all([
        commands.loadRoster.execute(selected.classId), commands.loadRoster.execute(targetClassId),
      ]);
      const source = sourceRoster.items.find((item) => item.studentId === selected.studentId);
      if (!source) throw new Error("이 학생의 배정이 변경되었습니다. 명단을 새로 불러온 뒤 다시 선택해 주세요.");
      if (targetRoster.items.some((item) => item.studentId === selected.studentId)) throw new Error("이미 해당 반에 배정된 학생입니다. 다른 반을 선택해 주세요.");
      const effectiveDate = getKoreaDateTimeParts().date;
      const signature = `${source.enrollmentId}:${source.enrollmentVersion}:${targetClassId}:${effectiveDate}`;
      if (attempt.current.signature !== signature) attempt.current = { signature, key: crypto.randomUUID() };
      await commands.updateEnrollments.execute({ kind: "transfer", classId: targetClassId,
        sources: [{ enrollmentId: source.enrollmentId, enrollmentVersion: source.enrollmentVersion }],
        effectiveDate, idempotencyKey: attempt.current.key });
      setSelected(null);
      setRevision((value) => value + 1);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "이동하지 못했습니다. 다시 시도해 주세요.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  };
  const updateRoster = useCallback((roster: ClassRoster) => setRosters((current) => ({ ...current, [roster.classId]: roster })), []);
  return { rosters, updateRoster, selected, setSelected, pending, error, move, reload: () => setRevision((value) => value + 1) };
}
