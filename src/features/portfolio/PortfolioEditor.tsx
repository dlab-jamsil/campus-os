import { useId, useState } from "react";
import { courseTool, portfolioTools, safePortfolioUrl, toolLabels, type PortfolioContent, type PortfolioCourse, type PortfolioWork } from "../../entities/portfolio/model";
import type { PortfolioCommands } from "../../entities/portfolio/ports";
import { Modal } from "../../shared/ui/Modal";
import { portfolioRunGuides } from "../../entities/portfolio/run-guide";
import styles from "./Portfolio.module.css";
export function PortfolioEditor({ studentId, studentName, courses, currentCourseId, work, commands, canPublish = false, onClose, onSaved }: {
  studentId: string; studentName: string; courses: PortfolioCourse[]; currentCourseId?: string; work?: PortfolioWork;
  commands: PortfolioCommands; canPublish?: boolean; onClose: () => void; onSaved: (work: PortfolioWork) => void;
}) {
  const initialCourse = courses.find(course => course.id === currentCourseId) ?? courses[0];
  const [content, setContent] = useState<PortfolioContent>(() => work ? { courseId: work.courseId, title: work.title, description: work.description, tool: work.tool, sourceUrl: work.sourceUrl, mediaType: work.mediaType, mediaUrl: work.mediaUploadId ? null : work.mediaUrl, mediaUploadId: work.mediaUploadId, mediaAltText: work.mediaAltText } : { courseId: initialCourse?.id ?? "", title: "", description: "", tool: initialCourse?.defaultTool ?? courseTool(initialCourse?.name ?? ""), sourceUrl: null, mediaType: "NONE", mediaUrl: null, mediaAltText: null, mediaUploadId: null });
  const [expanded, setExpanded] = useState(false);
  const [publish, setPublish] = useState(false);
  const [error, setError] = useState("");
  const [uploadLabel, setUploadLabel] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedDraft, setSavedDraft] = useState<PortfolioWork | undefined>();
  const id = useId();
  const busy = saving || commands.upload.isPending;
  const update = <K extends keyof PortfolioContent>(key: K, value: PortfolioContent[K]) => setContent(current => ({ ...current, [key]: value }));
  const save = async (submit: boolean) => {
    if (busy) return;
    setError("");
    if (!content.courseId || !content.title.trim() || !content.description.trim()) { setError("과정, 제목, 작품 설명을 입력해 주세요."); return; }
    if (content.sourceUrl && !safePortfolioUrl(content.sourceUrl)) { setError("작품 링크는 https://로 시작하는 주소를 입력해 주세요."); return; }
    if (!content.sourceUrl && !content.mediaUploadId && !content.mediaUrl) { setError("작품 링크 또는 영상·이미지를 추가해 주세요."); return; }
    if (content.mediaType !== "NONE" && !content.mediaAltText?.trim()) { setError("영상·이미지의 내용을 짧게 설명해 주세요."); return; }
    setSaving(true);
    try {
      const saved = await commands.save.execute({ studentId, work: savedDraft ?? work, content: { ...content, title: content.title.trim(), description: content.description.trim() }, publish: submit && canPublish && publish });
      // A persisted draft is kept if the separate submit command fails.
      if (submit && saved.status !== "APPROVED" && saved.status !== "SUBMITTED") {
        try { onSaved(await commands.act.execute({ work: saved, action: "submit" })); }
        catch (cause) { setSavedDraft(saved); setError(`작성 내용은 저장했지만 제출하지 못했어요. ${cause instanceof Error ? cause.message : "다시 제출해 주세요."}`); }
      } else onSaved(saved);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "저장하지 못했어요."); }
    finally { setSaving(false); }
  };
  return <Modal title={work ? "작품 수정" : canPublish ? "학생 대신 올리기" : "프로젝트 올리기"} placement="drawer" onClose={onClose} dismissible={!busy} dismissOnBackdrop={false}>
    <form className={styles.form} onSubmit={event => { event.preventDefault(); void save(true); }}>
      <p><strong>{studentName}</strong>의 작품{canPublish && " · 등록한 선생님의 이름도 기록돼요."}</p>
      <label htmlFor={`${id}-course`}>과정<select id={`${id}-course`} value={content.courseId} disabled={busy} onChange={event => { const course = courses.find(item => item.id === event.target.value); setContent(current => ({ ...current, courseId: event.target.value, tool: course?.defaultTool ?? courseTool(course?.name ?? "") })); }} required><option value="" disabled>과정 선택</option>{courses.map(course => <option key={course.id} value={course.id}>{course.name}</option>)}</select></label>
      <fieldset disabled={busy}><legend>만든 도구</legend><div className={styles.tools}>{(expanded ? portfolioTools : [content.tool]).map(tool => <label key={tool}><input type="radio" name={`${id}-tool`} value={tool} checked={content.tool === tool} onChange={() => update("tool", tool)} />{toolLabels[tool]}</label>)}</div><button className="ghost-button" type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? "도구 접기" : "다른 도구 보기"}</button></fieldset>
      <section className={styles.guide} aria-labelledby={`${id}-guide`} aria-live="polite"><h3 id={`${id}-guide`}>{toolLabels[content.tool]} 작품 올리는 방법</h3><p>{portfolioRunGuides[content.tool].submit}</p><p>{portfolioRunGuides[content.tool].shown}</p></section>
      <label htmlFor={`${id}-link`}>작품 링크<input id={`${id}-link`} type="url" maxLength={2048} placeholder="https://" value={content.sourceUrl ?? ""} disabled={busy} onChange={event => update("sourceUrl", event.target.value || null)} /><small>{portfolioRunGuides[content.tool].mode === "video" ? "코드 저장소 주소가 있으면 붙여 넣어요." : portfolioRunGuides[content.tool].mode === "deploy" ? "배포한 주소를 붙여 넣어요." : "공유한 작품 주소를 붙여 넣어요."}</small></label>
      <label htmlFor={`${id}-title`}>제목<input id={`${id}-title`} required maxLength={150} value={content.title} disabled={busy} onChange={event => update("title", event.target.value)} /></label>
      <label htmlFor={`${id}-description`}>작품 설명<textarea id={`${id}-description`} required maxLength={5000} rows={4} value={content.description} disabled={busy} onChange={event => update("description", event.target.value)} placeholder="무엇을 만들었나요? 가장 신경 쓴 부분도 알려 주세요." /></label>
      <label htmlFor={`${id}-file`}>영상·이미지 추가<input id={`${id}-file`} type="file" accept="video/mp4,video/webm,image/png,image/jpeg,image/webp" disabled={busy} onChange={async event => {
        const file = event.target.files?.[0]; event.target.value = ""; if (!file) return; setError(""); setUploadLabel("");
        try { const uploaded = await commands.upload.execute({ studentId, file, onPhase: phase => setUploadLabel({ preparing: "업로드를 준비하고 있어요.", uploading: "파일을 올리고 있어요. 완료 후 제출할 수 있어요.", completing: "업로드한 파일을 확인하고 있어요." }[phase]) }); setContent(current => ({ ...current, mediaType: uploaded.mediaType, mediaUploadId: uploaded.id, mediaUrl: null })); setUploadLabel(`${file.name} 업로드 완료`); }
        catch (cause) { setUploadLabel(""); setError(cause instanceof Error ? cause.message : "업로드하지 못했어요."); }
      }} /><small>영상 MP4·WebM 200MB 이하(2분 권장), 이미지 PNG·JPEG·WebP 10MB 이하</small></label>
      <p role="status">{uploadLabel}</p>
      {content.mediaType !== "NONE" && <><label htmlFor={`${id}-alt`}>영상·이미지 설명<input id={`${id}-alt`} maxLength={500} required value={content.mediaAltText ?? ""} disabled={busy} onChange={event => update("mediaAltText", event.target.value)} /></label><button type="button" className="ghost-button" disabled={busy} onClick={() => { setContent(current => ({ ...current, mediaType: "NONE", mediaUploadId: null, mediaUrl: null, mediaAltText: null })); setUploadLabel(""); }}>첨부 빼기</button></>}
      {work?.status === "APPROVED" ? <p className={styles.notice}>수정하면 보호자 공개와 대표 작품 지정이 해제돼요. 선생님이 다시 확인한 뒤 공개됩니다.</p> : <p className={styles.notice}>제출한 작품은 선생님이 확인한 뒤 보호자에게 공개돼요.</p>}
      {canPublish && !work && <label className={styles.checkbox}><input type="checkbox" checked={publish} disabled={busy} onChange={event => setPublish(event.target.checked)} />작품을 확인했으며 바로 보호자에게 공개합니다.</label>}
      {error && <p role="alert" className={styles.error}>{error}</p>}
      <div className={styles.actions}><button className="ghost-button" type="button" disabled={busy} onClick={() => void save(false)}>작성 내용 저장</button><button className="primary-button button-brand" disabled={busy} type="submit">{saving ? "저장 중…" : publish ? "등록하고 공개" : work ? "수정하고 제출" : "선생님께 제출"}</button></div>
    </form>
  </Modal>;
}
