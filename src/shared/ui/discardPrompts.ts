export type DiscardPrompt = { description: string; confirmLabel: string };

export const discardPrompts = {
  close: { description: "닫으면 입력한 내용이 사라져요.", confirmLabel: "닫기" },
  move: { description: "이동하면 입력한 내용이 사라져요.", confirmLabel: "이동하기" },
  changeStudent: { description: "다른 학생을 고르면 작성 중인 메모가 사라져요.", confirmLabel: "메모 버리기" },
  saveWithoutMemo: { description: "수업 정보만 저장하고 작성 중인 메모는 버려요.", confirmLabel: "메모 버리고 저장" },
} satisfies Record<string, DiscardPrompt>;
