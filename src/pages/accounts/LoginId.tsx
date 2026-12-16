import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { IconButton } from "../../shared/ui/IconButton";
import styles from "./AccountsPage.module.css";

export function LoginId({ value }: { value: string }) {
  const [feedback, setFeedback] = useState("");
  useEffect(() => {
    if (!feedback) return;
    const timer = window.setTimeout(() => setFeedback(""), 2500);
    return () => window.clearTimeout(timer);
  }, [feedback]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setFeedback("복사 완료");
    } catch {
      setFeedback("복사 실패");
    }
  };
  return <div className={styles.loginId}>
    <span>{value}</span>
    <IconButton label={`${value} 로그인 아이디 복사`} tooltip="로그인 아이디 복사" onClick={() => void copy()}>
      {feedback === "복사 완료" ? <Check size={16} /> : <Copy size={16} />}
    </IconButton>
    <span role="status" className={feedback === "복사 실패" ? styles.failure : "sr-only"}>{feedback}</span>
  </div>;
}
