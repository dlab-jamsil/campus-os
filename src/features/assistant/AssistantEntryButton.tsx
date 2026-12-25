import { MessagesSquare } from "lucide-react";
import { assistantName } from "./assistant-copy";
import styles from "./AssistantEntryButton.module.css";

/** 상단 바의 운영 도우미 입구. 서버 상태가 켜짐일 때만 앱이 렌더링한다. */
export function AssistantEntryButton({ expanded, onOpen }: { expanded: boolean; onOpen: () => void }) {
  return <button aria-expanded={expanded} aria-haspopup="dialog" className={`ghost-button ${styles.entry}`} onClick={onOpen} type="button">
    <MessagesSquare aria-hidden="true" size={17} />
    <span>{assistantName}</span>
  </button>;
}
