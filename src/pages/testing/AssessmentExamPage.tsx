import { useEffect, useRef } from "react";
import type { AssessmentAnswerInput, AssessmentAttempt, AssessmentDetail } from "../../entities/testing/assessment-models";
import { StudentAssessmentAttempt } from "../../features/testing/StudentAssessmentAttempt";
import styles from "./AssessmentExamPage.module.css";

type Props = {
  attempt: AssessmentAttempt;
  detail: AssessmentDetail;
  error: Error | null;
  isSubmitting: boolean;
  onExit: () => void;
  onRefresh: () => Promise<AssessmentAttempt>;
  onSaveAnswer: (answer: AssessmentAnswerInput) => Promise<unknown>;
  onSubmit: (answers: AssessmentAnswerInput[]) => Promise<unknown>;
};

export function AssessmentExamPage(props: Props) {
  const current = useRef(props);
  current.current = props;
  useEffect(() => {
    if (props.attempt.status !== "IN_PROGRESS") return;
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    const popState = () => {
      if (!window.confirm("저장 완료된 답안은 유지됩니다. 아직 저장 중이거나 실패한 답안은 사라질 수 있고 제한 시간은 계속 진행됩니다. 나갈까요?")) { window.history.forward(); return; }
      current.current.onExit();
    };
    window.addEventListener("beforeunload", beforeUnload); window.addEventListener("popstate", popState);
    return () => { window.removeEventListener("beforeunload", beforeUnload); window.removeEventListener("popstate", popState); };
  }, [props.attempt.status]);
  return <main className={styles.shell}><StudentAssessmentAttempt key={props.attempt.id} {...props} dedicated onBack={props.onExit} onRefresh={props.onRefresh} /></main>;
}
