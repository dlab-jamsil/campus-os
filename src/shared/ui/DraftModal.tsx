import { createContext, useContext, useState, type ComponentProps, type ReactNode } from "react";
import { Modal } from "./Modal";
import { useUnsavedChanges } from "./useUnsavedChanges";

const CloseContext = createContext<(() => void) | null>(null);

export function DraftCancelButton({ children = "취소" }: { children?: ReactNode }) {
  const close = useContext(CloseContext);
  return <button className="ghost-button" disabled={!close} onClick={close ?? undefined} type="button">{children}</button>;
}

/** Pass only serializable editing values, excluding loading, validation and display state. */
export function DraftModal({ draft, onClose, children, ...props }: ComponentProps<typeof Modal> & { draft: unknown }) {
  const [initial] = useState(() => JSON.stringify(draft));
  const dirty = JSON.stringify(draft) !== initial;
  const { confirmDiscard, rememberField } = useUnsavedChanges(dirty);
  const requestClose = () => dirty ? confirmDiscard(onClose) : onClose();
  return <Modal {...props} onClose={requestClose} onFocusCapture={rememberField}>
    <CloseContext.Provider value={props.dismissible === false ? null : requestClose}>{children}</CloseContext.Provider>
  </Modal>;
}
