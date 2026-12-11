import { useCallback, useEffect, useRef, useState } from "react";
import type { AssessmentAnswerInput, AssessmentAttempt, AssessmentQuestion } from "../../entities/testing/assessment-models";

export const submissionAnswer = (question: AssessmentQuestion, value: string): AssessmentAnswerInput => ({
  questionId: question.id!, selectedOptionId: question.type === "MULTIPLE_CHOICE" ? value : null,
  textAnswer: question.type === "SHORT_TEXT" ? value : null, codeAnswer: question.type === "CODE" ? value : null,
});

export function useAssessmentDrafts(attempt: AssessmentAttempt, questions: AssessmentQuestion[], onSave: (answer: AssessmentAnswerInput) => Promise<unknown>) {
  const initial = () => Object.fromEntries(questions.map((question) => {
    const answer = attempt.answers.find((item) => item.questionId === question.id);
    return [question.id!, question.type === "MULTIPLE_CHOICE" ? answer?.selectedOptionId ?? "" : question.type === "CODE" ? answer?.codeAnswer ?? "" : answer?.textAnswer ?? ""];
  }));
  const [drafts, setDrafts] = useState<Record<string, string>>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const pending = useRef(new Map<string, string>());
  const running = useRef<Promise<void> | null>(null);
  const mounted = useRef(true);
  const context = useRef({ attempt, questions, onSave });
  context.current = { attempt, questions, onSave };
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);

  const flush = useCallback((): Promise<void> => {
    if (running.current) return running.current;
    if (!pending.current.size) return Promise.resolve();
    setSaving(true); setError(null);
    const request = async () => {
      while (pending.current.size && mounted.current) {
        if (context.current.attempt.status !== "IN_PROGRESS") throw new Error("응시 시간이 종료되었습니다. 서버에 저장된 답안으로 결과를 확인해 주세요.");
        const [id, value] = pending.current.entries().next().value!;
        const question = context.current.questions.find((item) => item.id === id)!;
        await context.current.onSave(submissionAnswer(question, value));
        // A response only acknowledges its own snapshot, never a newer edit.
        if (pending.current.get(id) === value) pending.current.delete(id);
      }
    };
    running.current = request().catch((cause: unknown) => {
      if (mounted.current) setError(cause instanceof Error ? cause : new Error("답안을 저장하지 못했습니다."));
      throw cause;
    }).finally(() => { running.current = null; if (mounted.current) setSaving(false); });
    return running.current;
  }, []);

  const change = (questionId: string, value: string) => {
    setDrafts((current) => ({ ...current, [questionId]: value }));
    pending.current.set(questionId, value);
    void flush().catch(() => undefined);
  };
  return { drafts, change, flush, saving, error, hasUnsaved: pending.current.size > 0 };
}
