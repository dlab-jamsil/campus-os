import { LoadingSkeleton } from "../../shared/ui/LoadingSkeleton";

export function SessionRestoreGate() {
  return <main aria-busy="true"><LoadingSkeleton variant="page" label="로그인 상태를 확인하는 중" /></main>;
}
