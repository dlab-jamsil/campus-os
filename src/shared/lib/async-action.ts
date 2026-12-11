import { isApiError } from "../api/api-error";

export async function runAsyncAction(
  action: () => Promise<unknown>,
  onError: (message: string) => void,
): Promise<boolean> {
  try {
    await action();
    return true;
  } catch (cause) {
    if (isApiError(cause) && cause.kind === "aborted") return false;
    const message = cause instanceof Error ? cause.message : "작업을 마치지 못했어요. 잠시 후 다시 시도해 주세요.";
    onError(message);
    return false;
  }
}
