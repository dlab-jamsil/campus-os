import { Bot, MessageCircle, Smile } from "lucide-react";
import type { ReactNode } from "react";
import styles from "./LessonDialogue.module.css";

export function LessonDialogue({
  side,
  name,
  children,
}: {
  side: string;
  name: string;
  children: ReactNode;
}) {
  const Avatar =
    name === "피코" ? Bot : name === "율이" ? Smile : MessageCircle;
  return (
    <div className={styles.dialogue} data-side={side}>
      <span
        className={styles.avatar}
        aria-hidden="true"
        contentEditable={false}
      >
        <Avatar size={22} />
      </span>
      <div className={styles.speech}>{children}</div>
    </div>
  );
}
