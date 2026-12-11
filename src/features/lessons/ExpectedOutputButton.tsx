import { useEffect, useRef, useState } from "react";
import type {
  LessonCodeRunInput,
  LessonCodeRunResult,
  LessonGradingRule,
} from "../../entities/models";

export function ExpectedOutputButton({
  lessonId,
  unitId,
  blockId,
  solution,
  rules,
  onRun,
  onChange,
}: {
  lessonId: string;
  unitId?: string;
  blockId: string;
  solution?: string;
  rules: LessonGradingRule[];
  onRun: (input: LessonCodeRunInput) => Promise<LessonCodeRunResult>;
  onChange: (rule: LessonGradingRule) => void;
}) {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const current = useRef({ rules, solution });
  current.current = { rules, solution };
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const generate = async () => {
    if (!solution?.trim()) {
      setMessage("정답 코드 탭에 코드를 먼저 작성해 주세요.");
      return;
    }
    if (!unitId || !/^\d+$/.test(unitId)) {
      setMessage("페이지를 먼저 저장해 주세요.");
      return;
    }
    const before = JSON.stringify({ rules, solution }),
      rule = rules.find((item) => item.blockId === blockId);
    if (rule?.comparison === "CODE_LINES") {
      setMessage("따라 만들기는 코드 단계로 판정합니다.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const tests = rule?.tests.length
        ? rule.tests
        : [{ input: "", expectedOutput: "" }];
      const next = [];
      let failures = 0;
      for (const test of tests) {
        const result = await onRun({
          lessonId,
          unitId,
          blockId,
          language: "python",
          code: solution,
          input: test.input,
        });
        if (!alive.current) return;
        if (!result.ok) failures++;
        next.push({
          ...test,
          expectedOutput: result.ok
            ? result.output.replace(/\r\n/g, "\n").replace(/\n$/, "")
            : test.expectedOutput,
        });
      }
      if (before !== JSON.stringify(current.current)) {
        setMessage("코드나 테스트가 바뀌었습니다. 다시 실행해 주세요.");
        return;
      }
      onChange({
        ...rule,
        blockId,
        comparison: rule?.comparison ?? "OUTPUT_CONTAINS",
        tests: next,
      });
      setMessage(
        failures
          ? `${failures}개 테스트의 실행을 확인해 주세요. 실행에 실패한 항목은 기존 출력을 보존했습니다.`
          : "정답 코드로 기대 출력을 채웠습니다.",
      );
    } catch (cause) {
      if (alive.current)
        setMessage(
          cause instanceof Error
            ? cause.message
            : "정답 코드를 실행하지 못했습니다.",
        );
    } finally {
      if (alive.current) setBusy(false);
    }
  };
  return (
    <div>
      <button
        type="button"
        className="ghost-button"
        disabled={busy}
        onClick={() => void generate()}
      >
        {busy ? "정답 코드 실행 중…" : "정답 코드로 기대 출력 채우기"}
      </button>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
