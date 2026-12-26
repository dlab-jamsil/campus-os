import { useId } from "react";
import { useConfirmation } from "../../shared/ui/useConfirmation";

type Props = {
  studentStatus?: "locked" | "active";
  name: string;
  savedLoginId: string;
  draftLoginId: string;
  isPending: boolean;
  statusChanged?: boolean;
  canReissue?: boolean;
  onReissue: () => Promise<void>;
};

export function ReissuePasswordAction({ studentStatus, name, savedLoginId, draftLoginId, isPending, statusChanged = false, canReissue = true, onReissue }: Props) {
  const confirm = useConfirmation();
  const hintId = useId();
  const loginIdChanged = draftLoginId !== savedLoginId;
  const showHint = canReissue && (loginIdChanged || statusChanged);
  const change = statusChanged ? (loginIdChanged ? "아이디와 계정 상태" : "계정 상태") : "아이디";
  const hint = draftLoginId
    ? `${change} 변경을 저장한 뒤 재발급할 수 있어요.`
    : "아이디를 입력하고 저장한 뒤 재발급할 수 있어요.";
  const request = async () => {
    if (await confirm({
      title: studentStatus ? "임시 비밀번호를 재발급할까요?" : `${savedLoginId} 계정의 임시 비밀번호를 다시 발급할까요?`,
      description: studentStatus
        ? `${name} 학생 (아이디 ${savedLoginId})\n${studentStatus === "locked" ? "계정 잠금이 해제됩니다. " : ""}모든 기기에서 로그아웃되고 기존 비밀번호는 더 이상 쓸 수 없습니다.\n새 비밀번호는 다음 화면에서 한 번만 보여 드립니다.`
        : `${name}님의 기존 비밀번호를 더 이상 사용할 수 없고 모든 기기에서 로그아웃됩니다.`,
      confirmLabel: "재발급",
    })) await onReissue();
  };

  return <>
    <button
      aria-describedby={showHint ? hintId : undefined}
      className="ghost-button"
      disabled={isPending || !canReissue || showHint}
      onClick={() => void request()}
      type="button"
    >임시 비밀번호 재발급</button>
    {showHint && <p id={hintId} role="status">{hint}</p>}
  </>;
}
