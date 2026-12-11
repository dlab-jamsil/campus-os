import { useUnsavedChanges } from "../../shared/ui/useUnsavedChanges";
import { useConfirmation } from "../../shared/ui/useConfirmation";
import { useContext, useEffect, useRef, useState } from "react";
import type { UnitGuide } from "../../entities/lesson/classroom-studio";
import { ClassroomStudioContext } from "./classroom-studio-context";

export function usePageGuideEditor(unit?: string) {
  const confirm = useConfirmation();
  const [revision, setRevision] = useState(0);
  const api = useContext(ClassroomStudioContext);
  const [guide, setGuide] = useState<UnitGuide>();
  const [opened, setOpened] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const base = useRef<UnitGuide | undefined>(undefined);
  const saving = useRef(false);
  useEffect(() => {
    let current = true;
    base.current = undefined;
    setGuide(undefined);
    setError("");
    if (!opened || !api || !unit || !/^\d+$/.test(unit)) return;
    setBusy(true);
    api
      .guide(unit)
      .then((value) => {
        if (current) {
          base.current = value;
          setGuide(value);
        }
      })
      .catch(() => {
        if (current) setError("해설을 불러오지 못했습니다.");
      })
      .finally(() => {
        if (current) setBusy(false);
      });
    return () => {
      current = false;
    };
  }, [api, unit, opened, revision]);
  const dirty = !!guide && guide !== base.current;
  const pendingChanges = useRef(false);
  pendingChanges.current = dirty;
  useUnsavedChanges(
    dirty,
    (from, to) =>
      pendingChanges.current &&
      (from.pathname !== to.pathname || from.search !== to.search),
  );
  const retry = async () => {
    if (
      saving.current ||
      (dirty &&
        !(await confirm({
          title: "저장된 해설을 다시 읽을까요?",
          description:
            "작성 중인 해설과 정답 코드를 서버에 마지막으로 저장한 내용으로 바꿉니다.",
          confirmLabel: "다시 읽기",
        })))
    )
      return;
    setRevision((n) => n + 1);
  };
  const save = async () => {
    if (!dirty) return true;
    if (!api || !unit || !guide || saving.current) return false;
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      const saved = await api.saveGuide(unit, guide);
      pendingChanges.current = false;
      base.current = saved;
      setGuide(saved);
      return true;
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "해설을 저장하지 못했습니다.",
      );
      return false;
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  return {
    guide,
    setGuide,
    available: !!api && !!unit && /^\d+$/.test(unit),
    busy,
    error,
    dirty,
    save,
    retry,
    discard: () => {setGuide(base.current);pendingChanges.current=false;setError("");},
    open: () => setOpened(true),
  };
}
export type PageGuideEditor = ReturnType<typeof usePageGuideEditor>;
