import { useId } from "react";
import { useConfirmation } from "../../shared/ui/useConfirmation";

type Props = {
  name: string;
  savedLoginId: string;
  draftLoginId: string;
  isPending: boolean;
  canReissue?: boolean;
  onReissue: () => Promise<void>;
};

export function ReissuePasswordAction({ name, savedLoginId, draftLoginId, isPending, canReissue = true, onReissue }: Props) {
  const confirm = useConfirmation();
  const hintId = useId();
  const showHint = canReissue && draftLoginId !== savedLoginId;
  const request = async () => {
    if (await confirm({
      title: `${savedLoginId} 계정의 임시 비밀번호를 다시 발급할까요?`,
      description: `${name}님의 기존 비밀번호를 더 이상 사용할 수 없고 모든 기기에서 로그아웃됩니다.`,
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
    {showHint && <p id={hintId} role="status">아이디 변경을 저장한 뒤 재발급할 수 있어요.</p>}
  </>;
}
