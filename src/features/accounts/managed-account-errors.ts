import { isApiError } from "../../shared/api/api-error";

export function managedAccountError(error: unknown) {
  if (!isApiError(error)) return "계정을 변경하지 못했습니다. 잠시 후 다시 시도해 주세요.";
  const details = error.details;
  const code = details && typeof details === "object" && "code" in details ? details.code : null;
  if (code === "STUDENT_ACCOUNT_EXISTS") return "이미 계정이 있는 학생입니다. 계정 관리에서 기존 계정을 확인해 주세요.";
  if (code === "LOGIN_ID_INVALID") return "아이디 입력 조건을 확인해 주세요.";
  if (code === "LOGIN_ID_CONFLICT") return "이미 사용 중인 아이디입니다. 다른 아이디를 입력해 주세요.";
  if (code === "ACCOUNT_VERSION_CONFLICT") return "다른 변경이 있었습니다. 창을 닫고 최신 계정을 다시 열어 주세요.";
  if (code === "ACCOUNT_INACTIVE") return "강사 관리에서 계정을 활성화한 뒤 재발급해 주세요.";
  if (code === "SELF_PASSWORD_RESET_NOT_ALLOWED") return "본인 비밀번호는 프로필의 비밀번호 변경에서 바꿔 주세요.";
  if (error.kind === "unauthorized") return "로그인이 만료되었습니다. 다시 로그인해 주세요.";
  if (error.kind === "forbidden") return "계정을 관리할 권한이 없습니다.";
  if (error.kind === "validation") return "이름과 아이디 입력 조건을 확인해 주세요.";
  if (error.kind === "network" || error.kind === "timeout") return "처리 결과를 확인하지 못했습니다. 계정 목록을 확인한 뒤 다시 시도해 주세요.";
  return "계정을 변경하지 못했습니다. 잠시 후 다시 시도해 주세요.";
}
export const LOGIN_ID_PATTERN = /^[a-z0-9][a-z0-9._-]{2,99}$/;
