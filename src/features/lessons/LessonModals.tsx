import { lessonQuestionImageTypes } from "../../entities/lesson/question-images";
import { useActionFeedback } from "../../shared/ui/useActionFeedback";
import { useEffect, useRef, useState } from "react";
import type { Lesson, LessonAttachmentUpload, LessonCollection } from "../../entities/models";
import { Modal } from "../../shared/ui/Modal";
import styles from "./LessonModals.module.css";

export function LessonCollectionModal({ isPending, onClose, onSave }: { isPending: boolean; onClose: () => void; onSave: (lesson: LessonCollection) => Promise<LessonCollection> }) {
  const feedback = useActionFeedback();
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  return (
    <Modal dismissOnBackdrop={false} dismissOnEscape={false} className="lesson-create-modal" onClose={onClose} title="교안 만들기">
      <div className="lesson-create-form">
        <label className="full"><span>교안명<span aria-hidden="true"> *</span></span><input required aria-label="교안명" maxLength={150} autoFocus onChange={(event) => setTitle(event.target.value)} placeholder="예: Python C1 기본 문법" value={title} /></label>
        <label className="full"><span>교안 설명</span><textarea maxLength={1000} onChange={(event) => setSummary(event.target.value)} placeholder="교안의 학습 범위와 목적을 입력하세요." rows={4} value={summary} /></label>
      </div>
      {feedback.notice}<div className="lesson-create-actions"><button className="ghost-button" disabled={isPending} onClick={onClose} type="button">취소</button><button className="primary-button" disabled={isPending || !title.trim()} onClick={() => void feedback.run(() => onSave({ id: `collection-${Date.now()}`, title: title.trim(), course: "", summary: summary.trim(), lessonIds: [] }))} type="button">{isPending ? "저장 중" : "교안 만들기"}</button></div>
    </Modal>
  );
}

export function LessonChapterModal({ collection, isPending, onClose, onSave }: { collection: LessonCollection; isPending: boolean; onClose: () => void; onSave: (lesson: Lesson) => Promise<Lesson> }) {
  const feedback = useActionFeedback();
  const [title, setTitle] = useState("");
  const [pageTitle, setPageTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [visibility, setVisibility] = useState("강사 전용");
  return (
    <Modal dismissOnBackdrop={false} dismissOnEscape={false} className="lesson-create-modal chapter-create-modal" onClose={onClose} title="챕터 추가">
      <div className="lesson-create-form">
        <label><span>챕터명</span><input maxLength={150} autoFocus onChange={(event) => setTitle(event.target.value)} placeholder="예: 0. 시작하기" value={title} /></label>
        <label><span>첫 페이지명</span><input maxLength={150} onChange={(event) => setPageTitle(event.target.value)} placeholder="예: 학습 목표" value={pageTitle} /></label>
        <label><span>작성 상태</span><select onChange={(event) => setVisibility(event.target.value)} value={visibility}><option value="강사 전용">초안</option><option value="학생 공개">공개에 포함</option></select></label>
        <label className="full"><span>챕터 설명</span><textarea maxLength={10000} onChange={(event) => setSummary(event.target.value)} placeholder="이 챕터에서 배울 내용을 입력하세요." rows={4} value={summary} /></label>
      </div>
      {feedback.notice}<div className="lesson-create-actions"><button className="ghost-button" disabled={isPending} onClick={onClose} type="button">취소</button><button className="primary-button" disabled={isPending} onClick={() => { const id = `lesson-${Date.now()}`; void feedback.run(() => onSave({ id, collectionId: collection.id, title: title.trim(), course: "", level: "전체", visibility, summary: summary.trim() || title.trim(), tags: [], kind: "document", units: [{ settings:{subtitle:"",lessonType:"book",graded:true}, sequence: 1, title: pageTitle.trim(), contentSchemaVersion: 1, blocks: [], resources: [] }], sections: [] })); }} type="button">{isPending ? "저장 중" : "챕터 추가"}</button></div>
    </Modal>
  );
}

const validWebUrl = (value: string) => { try { return ["https:", "http:"].includes(new URL(value).protocol); } catch { return false; } };

export function ExternalLessonModal({ lesson, isPending, onClose, onSave, onDelete }: {
  lesson?: Lesson;
  isPending: boolean;
  onClose: () => void;
  onSave: (lesson: Lesson) => Promise<void>;
  onDelete: (lesson: Lesson) => Promise<void>;
}) {
  const feedback = useActionFeedback();
  const [title, setTitle] = useState(lesson?.title ?? "");
  const [href, setHref] = useState(lesson?.href ?? "");
  const [visibility, setVisibility] = useState(lesson?.visibility ?? "학생 공개");
  const [summary, setSummary] = useState(lesson?.summary ?? "");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const close = () => { if (!isPending) onClose(); };
  if (lesson && confirmDelete) return (
    <Modal dismissOnBackdrop={false} dismissOnEscape={false} className="lesson-create-modal" onClose={close} title="외부 교안 삭제">
      <p>‘{lesson.title}’ 바로가기를 삭제할까요? 연결된 사이트는 그대로 유지됩니다.</p>
      {feedback.notice}
      <div className="lesson-create-actions">
        <button className="ghost-button" autoFocus disabled={isPending} onClick={() => setConfirmDelete(false)} type="button">취소</button>
        <button className="danger-button" disabled={isPending} onClick={() => void feedback.run(() => onDelete(lesson))} type="button">삭제</button>
      </div>
    </Modal>
  );
  const save = () => onSave({
    ...(lesson ?? { id: `external-${Date.now()}`, course: "", level: "외부", tags: ["외부 교안"], sections: [] }),
    title: title.trim(), visibility, summary: summary.trim(), kind: "external", href: href.trim(),
  });
  return (
    <Modal dismissOnBackdrop={false} dismissOnEscape={false} className="lesson-create-modal" onClose={close} title={lesson ? "외부 교안 수정" : "외부 교안 등록"}>
      <div className="lesson-create-form">
        <label className="full"><span>교안명<span aria-hidden="true"> *</span></span><input required aria-label="교안명" maxLength={150} autoFocus onChange={(event) => setTitle(event.target.value)} placeholder="예: Python 실습실" value={title} /></label>
        <label className="full"><span>주소<span aria-hidden="true"> *</span></span><input required maxLength={2048} onChange={(event) => setHref(event.target.value)} placeholder="https://" aria-label="주소" aria-describedby={href && !validWebUrl(href) ? "external-lesson-url-help" : undefined} type="url" aria-invalid={href ? !validWebUrl(href) : undefined} value={href} />{href && !validWebUrl(href) && <small id="external-lesson-url-help">http 또는 https로 시작하는 주소를 입력해 주세요.</small>}</label>
        <label><span>공개 범위</span><select onChange={(event) => setVisibility(event.target.value)} value={visibility}><option>학생 공개</option><option>강사 전용</option></select></label>
        <label className="full"><span>설명</span><textarea maxLength={10000} onChange={(event) => setSummary(event.target.value)} placeholder="사이트 설명을 입력하세요." rows={4} value={summary} /></label>
      </div>
      {feedback.notice}
      <div className="lesson-create-actions">
        {lesson && <button className="danger-button" type="button" disabled={isPending} onClick={() => setConfirmDelete(true)}>삭제</button>}
        <button className="ghost-button" disabled={isPending} onClick={close} type="button">취소</button>
        <button className="primary-button" disabled={isPending || !title.trim() || !validWebUrl(href.trim())} onClick={() => void feedback.run(save)} type="button">{isPending ? "저장 중" : lesson ? "저장" : "등록"}</button>
      </div>
    </Modal>
  );
}

export function LessonResourceModal({ isPending, onClose, onSave, onUploadAttachment, mediaKind, mediaOnly = false, imagesOnly = false }: { mediaKind?: "image" | "video"; mediaOnly?: boolean; imagesOnly?: boolean; isPending: boolean; onClose: () => void; onSave: (resource: NonNullable<Lesson["resources"]>[number]) => Promise<void>; onUploadAttachment: (input: { file: File; onProgress?: (percent: number) => void; signal?: AbortSignal }) => Promise<LessonAttachmentUpload> }) {
  const [kind, setKind] = useState<"link" | "file">(mediaOnly ? "file" : "link");
  const [title, setTitle] = useState("");
  const [href, setHref] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [visibility, setVisibility] = useState<"학생 공개" | "강사 전용">("학생 공개");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  useEffect(() => () => abortRef.current?.abort(), []);
  const uploading = progress !== null;
  const canSave = Boolean((title.trim() || mediaOnly) && (kind === "link" ? validWebUrl(href.trim()) : file));
  const close = () => { abortRef.current?.abort(); onClose(); };
  const save = async () => {
    setError(null);
    if (kind === "link") {
      try {
        await onSave({ id: `resource-${Date.now()}`, title: title.trim(), kind, href: href.trim(), visibility });
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "자료를 추가하지 못했습니다.");
      }
      return;
    }
    if (!file) return;
    if (mediaKind && !file.type.startsWith(mediaKind + "/")) { setError(mediaKind === "image" ? "이미지 파일을 선택해 주세요." : "동영상 파일을 선택해 주세요."); return; }
    if (imagesOnly && !lessonQuestionImageTypes.includes(file.type)) { setError("PNG, JPEG, GIF, WebP 이미지 파일을 선택해 주세요."); return; }
    const controller = new AbortController();
    abortRef.current = controller;
    setProgress(0);
    try {
      const uploaded = await onUploadAttachment({ file, signal: controller.signal, onProgress: setProgress });
      if (controller.signal.aborted) return;
      await onSave({
        id: `resource-${Date.now()}`,
        title: title.trim() || file.name.slice(0, 150),
        kind,
        fileName: uploaded.originalFileName,
        contentType: uploaded.contentType,
        sizeBytes: uploaded.sizeBytes,
        uploadId: uploaded.uploadId,
        visibility,
      });
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "파일을 올리지 못했습니다.");
      else setError("파일 업로드를 취소했습니다. 다시 시도할 수 있습니다.");
    } finally {
      abortRef.current = null;
      setProgress(null);
    }
  };

  return (
    <Modal dismissOnBackdrop={false} dismissOnEscape={false} className="lesson-create-modal lesson-resource-modal" eyebrow="첨부 자료" onClose={close} title="자료 추가">
      <div className="lesson-create-form" onChange={() => setError(null)}>
        <label><span>자료 유형</span><select disabled={uploading || mediaOnly} onChange={(event) => { setFile(null); setKind(event.target.value as "link" | "file"); setError(null); }} value={kind}><option value="link">웹 링크</option><option value="file">파일</option></select></label>
        <label><span>공개 범위</span><select disabled={imagesOnly || uploading} onChange={(event) => setVisibility(event.target.value as "학생 공개" | "강사 전용")} value={visibility}><option>학생 공개</option><option>강사 전용</option></select></label>
        <label className="full"><span>자료명{!mediaOnly && <span aria-hidden="true"> *</span>}</span><input aria-label="자료명" required={!mediaOnly} maxLength={150} autoFocus onChange={(event) => setTitle(event.target.value)} placeholder={mediaOnly ? "비워 두면 파일명을 사용합니다" : "예: 반복문 연습 문제"} value={title} /></label>
        {kind === "link" ? (
          <label className="full"><span>웹 주소<span aria-hidden="true"> *</span></span><input required maxLength={2048} onChange={(event) => setHref(event.target.value)} placeholder="https://" aria-label="웹 주소" aria-describedby={href && !validWebUrl(href) ? "lesson-resource-url-help" : undefined} type="url" aria-invalid={href ? !validWebUrl(href) : undefined} value={href} />{href && !validWebUrl(href) && <small id="lesson-resource-url-help">http 또는 https로 시작하는 주소를 입력해 주세요.</small>}</label>
        ) : (
          <label className="full lesson-file-field"><span>파일 선택<span aria-hidden="true"> *</span></span><input key="attachment-file" required aria-label="파일 선택" accept={mediaKind ? mediaKind + "/*" : imagesOnly ? lessonQuestionImageTypes.join(",") : mediaOnly ? "image/gif,image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime,.mov" : ".pdf,.docx,.pptx,.xlsx,.zip,.csv,.md,.txt,image/gif,image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime,.mov"} disabled={uploading} onChange={(event) => { setFile(event.target.files?.[0] ?? null); setError(null); }} type="file" /><small>{file ? `${file.name} · ${formatFileSize(file.size)}` : `${imagesOnly ? "PNG, JPEG, GIF, WebP 이미지" : mediaOnly ? "이미지, MP4, WebM, MOV 영상" : "PDF, 문서, 압축 파일, 텍스트, 이미지, MP4, WebM, MOV 영상"} · 최대 50MiB`}</small></label>
        )}
        <p className="full" role="status">{isPending ? "교안을 저장하고 있습니다. 저장이 끝나면 추가 버튼을 눌러 주세요." : "자료를 입력한 뒤 추가 버튼을 눌러 주세요."}</p>
        {uploading && <div aria-live="polite" className={`full ${styles.uploadProgress}`}><div><span>파일을 올리고 있습니다.</span><strong>{progress}%</strong></div><progress aria-label="파일 업로드 진행률" max="100" value={progress ?? 0} /></div>}
        {error && <div className={`full ${styles.uploadError}`} role="alert">{error}</div>}
      </div>
      <div className="lesson-create-actions"><button className="ghost-button" onClick={uploading ? () => abortRef.current?.abort() : close} type="button">{uploading ? "업로드 취소" : "취소"}</button><button className="primary-button" disabled={isPending || uploading || !canSave} onClick={() => void save()} type="button">{uploading ? "업로드 중" : error ? "다시 시도" : isPending ? "저장 중" : "추가"}</button></div>
    </Modal>
  );
}

function formatFileSize(sizeBytes: number) {
  if (sizeBytes < 1024) return `${sizeBytes}B`;
  if (sizeBytes < 1024 * 1024) return `${Math.ceil(sizeBytes / 1024)}KB`;
  return `${(sizeBytes / (1024 * 1024)).toFixed(1)}MB`;
}
