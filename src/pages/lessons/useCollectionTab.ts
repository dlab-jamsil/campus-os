import { useSearchParams } from "react-router-dom";
import type { ManagedCollectionTab } from "../../features/lessons/ManagedClassroomHome";

/** 교안 화면의 `tab` 주소 값. 평가지표는 접근 권한(objectives)이 있을 때만 엽니다. */
export function useCollectionTab(hasObjectives: boolean) {
  const [params, setParams] = useSearchParams();
  const requested = params.get("tab");
  const tab: ManagedCollectionTab = requested === "settings" || requested === "learning" || (requested === "objectives" && hasObjectives) ? requested : "contents";
  const setTab = (value?: ManagedCollectionTab) => {
    const next = new URLSearchParams(params);
    if (value) next.set("tab", value); else next.delete("tab");
    setParams(next);
  };
  return { tab, setTab };
}
