import { Trash2 } from "lucide-react";
import { IconButton } from "../../../shared/ui/IconButton";
import { useContext, useId, useRef, useState } from "react";
import type { PermanentDeletionInput } from "../api/permanent-deletion-repository";
import { DeletionContext } from "../model/deletion-context";
import { Modal } from "../../../shared/ui/Modal";
import { useActionFeedback } from "../../../shared/ui/useActionFeedback";
import styles from "./PermanentDeleteButton.module.css";

type Props = { input: PermanentDeletionInput; name: string; impact: string; onDeleted?: () => void };
export function PermanentDeleteButton({ input, name, impact, onDeleted }: Props) {
  const context = useContext(DeletionContext);
  const [open, setOpen] = useState(false);
  const feedback = useActionFeedback();
  const descriptionId = useId();
  const cancel = useRef<HTMLButtonElement>(null);
  if (!context?.canDelete) return null;
  const remove = async () => {
    if (await feedback.run(() => context.remove(input))) { setOpen(false); onDeleted?.(); }
  };
  const openDialog = () => { feedback.clear(); setOpen(true); };
  return <>
    {input.target === "student"
      ? <button className="danger-button" aria-label={`${name} 학생 삭제`} disabled={context.isPending} onClick={openDialog} type="button"><Trash2 aria-hidden="true" size={16} />학생 삭제</button>
      : input.target === "consultationLead"
      ? <button className="danger-button" aria-label={`${name} 삭제`} disabled={context.isPending} onClick={openDialog} type="button"><Trash2 aria-hidden="true" size={16} />삭제</button>
      : <IconButton tone="danger" disabled={context.isPending} onClick={openDialog} type="button" label={`${name} 삭제`}><Trash2 aria-hidden="true" size={17} /></IconButton>}
    {open && <Modal title={`${name} 삭제`} onClose={() => setOpen(false)} dismissible={!context.isPending} describedBy={descriptionId} initialFocusRef={cancel}>
      <div className={styles.content} id={descriptionId}>
        <p><strong>{name}</strong> 항목을 삭제합니다.</p>
        <p>{impact}</p>
        <p className={styles.warning}>삭제하면 되돌릴 수 없습니다.{input.target !== "certification" && " 기록을 남기려면 보관을 사용하세요."}</p>
        {feedback.notice}
        <div className={styles.actions}>
          <button className="ghost-button" ref={cancel} disabled={context.isPending} onClick={() => setOpen(false)} type="button">취소</button>
          <button className={styles.danger} disabled={context.isPending} onClick={() => void remove()} type="button">{context.isPending ? "삭제 중…" : "삭제"}</button>
        </div>
      </div>
    </Modal>}
  </>;
}
