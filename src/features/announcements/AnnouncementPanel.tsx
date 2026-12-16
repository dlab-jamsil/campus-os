import { Megaphone, Pencil, Pin } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { PermanentDeleteButton } from "../../entities/deletion/ui/PermanentDeleteButton";
import { useState } from "react";
import type { Announcement, AnnouncementAudience, CreateAnnouncementInput } from "../../entities/dashboard/api/dashboard-repository";
import { Modal } from "../../shared/ui/Modal";
import { FormField, SelectControl, TextareaControl, TextInput } from "../../shared/ui/FormControls";
import styles from "./AnnouncementPanel.module.css";

const audienceLabels: Record<AnnouncementAudience, string> = { ALL: "전체", OPERATOR: "운영진", INSTRUCTOR: "강사", STUDENT: "학생" };
const koreanDate = (date: Date) => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(date);
const newNoticeDuration = 7 * 24 * 60 * 60 * 1000;
function isRecentNotice(publishedAt: string) {
  const age = Date.now() - Date.parse(publishedAt);
  return age >= 0 && age < newNoticeDuration;
}
const dateLabel = (value: string) => new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric" }).format(new Date(value));

type Props = {
  initialLimit?: number;
  announcements: Announcement[];
  canCreate: boolean;
  error: Error | null;
  isLoading: boolean;
  isPending: boolean;
  onSave: (input: CreateAnnouncementInput, id?: number) => Promise<Announcement>;
  onRetry: () => void;
};

export function AnnouncementPanel({ initialLimit = 5, announcements, canCreate, error, isLoading, isPending, onSave, onRetry }: Props) {
  const [limit, setLimit] = useState(initialLimit);
  const [detailId, setDetailId] = useState<number | null>(null);
  const detail = announcements.find(item => item.id === detailId);
  const [editing, setEditing] = useState<Announcement | null | undefined>(undefined);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [audience, setAudience] = useState<AnnouncementAudience>("ALL");
  const [pinned, setPinned] = useState(false);
  const [expiresAt, setExpiresAt] = useState("");
  const [formError, setFormError] = useState("");
  const startEditing = (item: Announcement | null) => {
    setTitle(item?.title ?? "");
    setContent(item?.content ?? "");
    setAudience(item?.audience ?? "ALL");
    setPinned(item?.pinned ?? false);
    setExpiresAt(item?.expiresAt ? koreanDate(new Date(item.expiresAt)) : "");
    setFormError("");
    setEditing(item);
  };
  const submit = async () => {
    if (!canCreate || isPending || !title.trim() || !content.trim()) return;
    setFormError("");
    try {
      await onSave({ title: title.trim(), content: content.trim(), audience, pinned, expiresAt: expiresAt ? new Date(`${expiresAt}T23:59:59+09:00`).toISOString() : null }, editing?.id);
      setEditing(undefined);
    } catch (cause) { setFormError(cause instanceof Error ? cause.message : "공지를 저장하지 못했습니다."); }
  };

  return <>
    <article className={`section-panel ${styles.panel}`}>
      <header className={styles.heading}>
        <h2>공지사항</h2>
        {canCreate && <IconButton label="공지 등록" disabled={isLoading} onClick={() => startEditing(null)} type="button"><Megaphone aria-hidden="true" size={18} /></IconButton>}
      </header>
      <div className={styles.list}>
        {error ? <div className={styles.empty} role="alert"><p>공지를 불러오지 못했습니다.</p><button className="ghost-button" onClick={onRetry} type="button">다시 불러오기</button></div> : isLoading ? <p className={styles.empty} role="status">공지를 불러오는 중입니다.</p> : announcements.length === 0 ? <p className={styles.empty} role="status">현재 확인할 공지가 없습니다.</p> : announcements.slice(0, limit).map((item) => <article className={styles.item} key={item.id}>
          <button type="button" className={styles.read} aria-haspopup="dialog" onClick={() => setDetailId(item.id)}>
            <span className={styles.itemMeta}>{item.pinned && <span className={styles.pin}><Pin aria-hidden="true" size={12} /> 고정</span>}<span>{audienceLabels[item.audience]}</span><time dateTime={item.publishedAt}>{dateLabel(item.publishedAt)}</time>
              {isRecentNotice(item.publishedAt) && <b className={styles.newBadge}><span className="sr-only">새 공지</span><small aria-hidden="true">NEW</small></b>}
            </span>
            <strong>{item.title}</strong>
          </button>
          {canCreate && <IconButton label={`${item.title} 편집`} tooltip="공지 편집" onClick={() => startEditing(item)} type="button"><Pencil aria-hidden="true" size={16} /></IconButton>}
        </article>)}
        {!error && !isLoading && announcements.length > limit && <button className="ghost-button" onClick={() => setLimit(value => value + 5)} type="button">공지 더보기</button>}
      </div>
    </article>
    {detail && <Modal eyebrow="공지사항" onClose={() => setDetailId(null)} title={<span className={styles.detailTitle}>{detail.title}</span>}>
      <div className={styles.itemMeta}>{detail.authorName} · {audienceLabels[detail.audience]} · {dateLabel(detail.publishedAt)}</div>
      <p className={styles.content}>{detail.content}</p>
    </Modal>}
    {canCreate && editing !== undefined && <Modal dismissible={!isPending} onClose={() => setEditing(undefined)} title={editing ? "공지 편집" : "공지 등록"}>
      <div className={styles.form}>
        <FormField label="제목"><TextInput autoFocus maxLength={150} onChange={(event) => setTitle(event.target.value)} placeholder="무엇을 알려야 하나요?" value={title} /></FormField>
        <FormField label="내용"><TextareaControl maxLength={3000} onChange={(event) => setContent(event.target.value)} placeholder="필요한 안내를 구체적으로 적어 주세요." rows={7} value={content} /></FormField>
        <div className={styles.formRow}>
          <FormField label="보이는 계정"><SelectControl onChange={(event) => setAudience(event.target.value as AnnouncementAudience)} value={audience}>{Object.entries(audienceLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</SelectControl></FormField>
          <FormField label="게시 종료일 (선택)"><TextInput min={koreanDate(new Date())} onChange={(event) => setExpiresAt(event.target.value)} type="date" value={expiresAt} /><small className={styles.fieldHint}>비워두면 종료일 없이 계속 게시됩니다.</small></FormField>
        </div>
        <label className={styles.checkbox}><input checked={pinned} onChange={(event) => setPinned(event.target.checked)} type="checkbox" /> 목록 위에 고정</label>
        {formError && <p className={styles.error} role="alert">{formError}</p>}
        <div className={styles.actions}>
          {editing && !isPending && <div className={styles.remove}><PermanentDeleteButton input={{ target: "announcement", id: editing.id }} name={editing.title} impact="공지 제목과 내용이 모든 대상의 공지 목록에서 사라집니다." onDeleted={() => setEditing(undefined)} /></div>}
          <button className="ghost-button" disabled={isPending} onClick={() => setEditing(undefined)} type="button">취소</button>
          <button className="primary-button" disabled={!title.trim() || !content.trim() || isPending} onClick={submit} type="button">{isPending ? "저장 중…" : editing ? "저장" : "공지 등록"}</button>
        </div>
      </div>
    </Modal>}
  </>;
}
