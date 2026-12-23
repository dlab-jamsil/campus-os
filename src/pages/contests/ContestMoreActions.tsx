import { MoreHorizontal } from "lucide-react";
import { useId, useRef, useState } from "react";
import { IconButton } from "../../shared/ui/IconButton";
import styles from "./ContestMoreActions.module.css";

type Props = {
  name: string;
  archiving: boolean;
  deleting: boolean;
  onArchive?: () => void;
  onDelete: () => void;
};

export function ContestMoreActions({ name, archiving, deleting, onArchive, onDelete }: Props) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  function prepare(button: HTMLButtonElement) {
    trigger.current = button;
    if (!menu.current || CSS.supports("position-anchor: --contest-more")) return;
    const rect = button.getBoundingClientRect();
    menu.current.style.top = `${rect.bottom + 6}px`;
    menu.current.style.right = `${Math.max(8, window.innerWidth - rect.right)}px`;
  }

  function select(action: () => void) {
    // Restore focus before the command disables its button or the dialog records its opener.
    menu.current?.hidePopover();
    trigger.current?.focus({ preventScroll: true });
    action();
  }

  return <>
    <IconButton popoverTarget={id} className={styles.moreTrigger} aria-expanded={open}
      onClick={event => prepare(event.currentTarget)} label={`${name} 대회 더보기`}>
      <MoreHorizontal aria-hidden="true" size={18} />
    </IconButton>
    <div ref={menu} id={id} popover="auto" className={styles.more} role="group"
      aria-label={`${name} 대회 작업`} onToggle={event => setOpen(event.newState === "open")}>
      {onArchive && <button className="ghost-button" disabled={archiving} onClick={() => select(onArchive)} type="button">보관</button>}
      <button className="danger-button" disabled={deleting} onClick={() => select(onDelete)} type="button">삭제</button>
    </div>
  </>;
}
