import type { PythonPracticeDenial } from "../../entities/integration/models";

export type ConnectAction = "retry" | "resume" | "change-password" | "switch-account" | "campus";

export type ConnectCopy = { title: string; body: string; primary?: ConnectAction; secondary?: ConnectAction };

export const progressCopy: ConnectCopy = {
  title: "Python 연습으로 이동하고 있어요",
  body: "캠퍼스 계정을 확인한 뒤 Python 연습 화면이 열려요.",
};

export const pausedCopy: ConnectCopy = {
  title: "Python 연습으로 이동할까요?",
  body: "이동을 멈춘 화면으로 돌아왔어요. 계속하려면 아래 버튼을 눌러 주세요.",
  primary: "resume",
  secondary: "campus",
};

/** 응답 주소가 등록된 PP 주소가 아니면 다시 시도해도 같은 결과라 캠퍼스로 돌아가기를 먼저 둔다. */
export const untrustedRedirectCopy = (message: string): ConnectCopy => ({
  title: "Python 연습으로 이동하지 못했어요",
  body: message,
  primary: "campus",
  secondary: "retry",
});

export const failedCopy = (message: string): ConnectCopy => ({
  title: "Python 연습으로 이동하지 못했어요",
  body: message,
  primary: "retry",
  secondary: "campus",
});

/** remainingSeconds는 화면이 1초마다 줄여 넘긴다. 0이면 지금 다시 시도할 수 있다. */
const retryWait = (remainingSeconds?: number) => remainingSeconds === undefined
  ? "잠시 기다린 뒤 다시 시도해 주세요."
  : remainingSeconds > 0 ? `${remainingSeconds}초 뒤에 다시 시도할 수 있어요.` : "지금 다시 시도할 수 있어요.";

export const denialCopy = (reason: PythonPracticeDenial, remainingSeconds?: number): ConnectCopy => {
  switch (reason) {
    case "invalid-request": return {
      title: "연결 요청을 확인할 수 없어요",
      body: "주소가 바뀌었거나 오래된 링크예요. Python 연습에서 캠퍼스 계정 로그인을 다시 눌러 주세요.",
      primary: "campus",
    };
    case "role-not-allowed": return {
      title: "Python 연습은 관리자와 학생만 이용해요",
      body: "지금 계정으로는 연결할 수 없어요. 다른 계정으로 이용하려면 로그아웃한 뒤 다시 로그인해 주세요.",
      primary: "switch-account",
      secondary: "campus",
    };
    case "campus-not-allowed": return {
      title: "이 캠퍼스는 아직 Python 연습과 연결되지 않았어요",
      body: "캠퍼스 관리자에게 연결을 요청해 주세요.",
      primary: "campus",
    };
    case "password-change-required": return {
      title: "비밀번호를 먼저 바꿔 주세요",
      body: "임시 비밀번호로는 Python 연습에 연결할 수 없어요. 비밀번호를 바꾼 뒤 Python 연습에서 다시 시작해 주세요.",
      primary: "change-password",
      secondary: "switch-account",
    };
    case "disabled": return {
      title: "Python 연습 연결이 아직 열리지 않았어요",
      body: "지금은 캠퍼스 계정으로 Python 연습에 들어갈 수 없어요. 연결이 열린 뒤 다시 시도하고, 궁금한 점은 담당 선생님이나 캠퍼스 관리자에게 문의해 주세요.",
      primary: "campus",
    };
    case "rate-limited": return {
      title: "요청이 많아 잠시 기다려야 해요",
      body: retryWait(remainingSeconds),
      primary: "retry",
      secondary: "campus",
    };
  }
};

export const actionLabels: Record<ConnectAction, string> = {
  retry: "다시 시도",
  resume: "Python 연습으로 이동",
  "change-password": "비밀번호 변경",
  "switch-account": "다른 계정으로 로그인",
  campus: "캠퍼스로 돌아가기",
};
