/** Python 연습 서비스 계정 연동(백엔드 docs/PYTHON_PRACTICE_INTEGRATION_API.md)의 화면 모델. */
export const PYTHON_PRACTICE_CLIENT_ID = "python-practice";

/** PP가 연결 화면 쿼리로 넘긴 인가 요청. state와 codeChallenge는 화면·로그·오류 정보에 남기지 않는다. */
export type PythonPracticeAuthorizationRequest = {
  clientId: typeof PYTHON_PRACTICE_CLIENT_ID | "ai-studio";
  state: string;
  codeChallenge: string;
  codeChallengeMethod: "S256";
  returnPath: string;
};

export type PythonPracticeIntegration = {
  enabled: boolean;
  origin: string | null;
  allowed: boolean;
  reasonCode: string | null;
};

export type PythonPracticeAuthorization = {
  redirectUrl: string;
  expiresInSeconds: number;
};

/** 발급 전후에 사용자에게 안내할 거부 사유. 네트워크·서버 오류는 재시도 대상이라 여기에 넣지 않는다. */
export type PythonPracticeDenial =
  | "invalid-request"
  | "role-not-allowed"
  | "campus-not-allowed"
  | "password-change-required"
  | "disabled"
  | "rate-limited";
