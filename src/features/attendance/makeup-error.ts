import { isApiError } from "../../shared/api/api-error";
export const makeupError = (error: unknown) => {
  if (isApiError(error) && error.status === 409) return "다른 변경 또는 문자 발송 처리와 겹쳤습니다. 최신 내용을 다시 불러온 뒤 시도해 주세요. 이미 등록한 보강은 보강 관리에서 수정해 주세요.";
  if (isApiError(error) && [403, 404].includes(error.status ?? 0)) return "이 보강을 관리할 수 없습니다. 학원 관리자에게 담당 수업과 출결 권한을 확인해 주세요.";
  return error instanceof Error ? error.message : "처리하지 못했습니다. 다시 시도해 주세요.";
};
