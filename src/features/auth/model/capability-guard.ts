export const guardCommand = <Args extends unknown[], Result>(
  allowed: boolean,
  command: (...args: Args) => Promise<Result>,
) => async (...args: Args): Promise<Result> => {
  if (!allowed) throw new Error("이 작업을 수행할 권한이 없습니다.");
  return command(...args);
};
