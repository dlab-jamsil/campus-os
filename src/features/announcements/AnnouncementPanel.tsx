import { PermanentDeleteButton } from "../../entities/deletion/ui/PermanentDeleteButton";
import { useState } from "react";
import { Megaphone, Pin } from "lucide-react";
import type { Announcement, AnnouncementAudience, CreateAnnouncementInput } from "../../entities/dashboard/api/dashboard-repository";
import { Modal } from "../../shared/ui/Modal";
import { FormField, SelectControl, TextareaControl, TextInput } from "../../shared/ui/FormControls";
import styles from "./AnnouncementPanel.module.css";

const audienceLabels: Record<AnnouncementAudience, string> = { ALL: "전체", OPERATOR: "운영진", INSTRUCTOR: "강사", STUDENT: "학생" };
const dateLabel = (value: string) => new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric" }).format(new Date(value));

type Props = {
  announcements: Announcement[];
  canCreate: boolean;
  error: Error | null;
  isLoading: boolean;
  isPending: boolean;
  onCreate: (input: CreateAnnouncementInput) => Promise<Announcement>;
  onRetry: () => void;
};

export function AnnouncementPanel({ announcements, canCreate, error, isLoading, isPending, onCreate, onRetry }: Props) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [audience, setAudience] = useState<AnnouncementAudience>("ALL");
  const [pinned, setPinned] = useState(false);
  const [expiresAt, setExpiresAt] = useState("");
  const [formError, setFormError] = useState("");
  const submit = async () => {
    if (!title.trim() || !content.trim()) return;
    setFormError("");
    try {
      await onCreate({ title: title.trim(), content: content.trim(), audience, pinned, expiresAt: expiresAt ? new Date(`${expiresAt}T23:59:59+09:00`).toISOString() : null });
      setTitle(""); setContent(""); setAudience("ALL"); setPinned(false); setExpiresAt(""); setOpen(false);
    } catch (cause) { setFormError(cause instanceof Error ? cause.message : "공지를 등록하지 못했습니다."); }
  };

  return <>
    <article className={`section-panel ${styles.panel}`}>
      <header className={styles.heading}>
        <div><h2>공지사항</h2><span>캠퍼스에서 함께 확인할 안내입니다.</span></div>
        {canCreate && <button className="ghost-button" disabled={isLoading} onClick={() => setOpen(true)} type="button"><Megaphone size={15} /> 공지 등록</button>}
      </header>
      <div className={styles.list}>
        {error ? <div className={styles.empty} role="alert"><p>공지를 불러오지 못했습니다.</p><button className="ghost-button" onClick={onRetry} type="button">다시 불러오기</button></div> : isLoading ? <p className={styles.empty} role="status">공지를 불러오는 중입니다.</p> : announcements.length === 0 ? <p className={styles.empty} role="status">현재 확인할 공지가 없습니다.</p> : announcements.map((item) => <article className={styles.item} key={item.id}>
          <div className={styles.itemMeta}>{item.pinned && <span className={styles.pin}><Pin size={12} /> 고정</span>}<span>{audienceLabels[item.audience]}</span><time dateTime={item.publishedAt}>{dateLabel(item.publishedAt)}</time></div>
          <strong>{item.title}</strong><p>{item.content}</p><small>{item.authorName}</small><PermanentDeleteButton input={{ target: "announcement", id: item.id }} name={item.title} impact="공지 제목과 내용이 모든 대상의 공지 목록에서 사라집니다." />
        </article>)}
      </div>
    </article>
    {open && <Modal eyebrow="캠퍼스 안내" onClose={() => setOpen(false)} title="공지 등록">
      <div className={styles.form}>
        <FormField label="제목"><TextInput autoFocus maxLength={150} onChange={(event) => setTitle(event.target.value)} placeholder="무엇을 알려야 하나요?" value={title} /></FormField>
        <FormField label="내용"><TextareaControl maxLength={3000} onChange={(event) => setContent(event.target.value)} placeholder="필요한 안내를 구체적으로 적어 주세요." rows={7} value={content} /></FormField>
        <div className={styles.formRow}>
          <FormField label="보이는 계정"><SelectControl onChange={(event) => setAudience(event.target.value as AnnouncementAudience)} value={audience}>{Object.entries(audienceLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SelectControl></FormField>
          <FormField label="게시 종료일 (선택)"><TextInput min={new Date().toISOString().slice(0, 10)} onChange={(event) => setExpiresAt(event.target.value)} type="date" value={expiresAt} /><small className={styles.fieldHint}>비워두면 종료일 없이 계속 게시됩니다.</small></FormField>
        </div>
        <label className={styles.checkbox}><input checked={pinned} onChange={(event) => setPinned(event.target.checked)} type="checkbox" /> 목록 위에 고정</label>
        {formError && <p className={styles.error} role="alert">{formError}</p>}
        <div className={styles.actions}><button className="ghost-button" disabled={isPending} onClick={() => setOpen(false)} type="button">취소</button><button className="primary-button" disabled={!title.trim() || !content.trim() || isPending} onClick={submit} type="button">{isPending ? "등록 중…" : "공지 등록"}</button></div>
      </div>
    </Modal>}
  </>;
}
