import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, Download } from "lucide-react";
import type { Lesson, LessonCollection } from "../../entities/models";
import type { StudioApi } from "../../entities/lesson/classroom-studio";
import type { LessonAttachmentDownloader } from "../../entities/lesson/markdown-download";
import { exportFileName, planLessonMarkdownExport } from "../../entities/lesson/markdown-export";
import { downloadFile } from "../../shared/lib/download-file";
import styles from "./LessonMarkdownExport.module.css";

type Props = { studio?: StudioApi | null; collection: LessonCollection; chapters: Lesson[]; onDownloadAttachment: LessonAttachmentDownloader; onClose: () => void };
export function LessonMarkdownExport({ studio, collection, chapters, onDownloadAttachment, onClose }: Props) {
  const [scope, setScope] = useState("");
  const [activeFormat, setActiveFormat] = useState<"markdown" | "html" | null>(null);
  const busy = activeFormat !== null;
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => { controller.current?.abort(); controller.current = null; }, []);
  const selected = scope ? chapters.filter(chapter => chapter.id === scope) : chapters;
  const result = useMemo(() => {
    try { return { plan: planLessonMarkdownExport(selected), error: "" }; }
    catch (cause) { return { plan: null, error: cause instanceof Error ? cause.message : "교안의 첨부 정보를 확인해 주세요." }; }
  }, [chapters, scope]); // Selection follows the saved chapters, never an editor draft.
  const archive = !scope || Boolean(result.plan?.assets.length);
  const start = async (format: "markdown" | "html" = "markdown") => {
    if (!selected.length || controller.current || (format === "html" ? !studio : !result.plan)) return;
    const job = new AbortController(); controller.current = job;
    setActiveFormat(format); setError(""); setStatus("저장된 교안을 준비하고 있습니다…");
    try {
      const blob = format === "html" && studio
        ? await (await import("./offline/standalone")).standalone(collection, selected, studio, onDownloadAttachment, job.signal, setStatus)
        : archive
        ? await (await import("../../entities/lesson/markdown-download")).buildLessonMarkdownZip(result.plan!, onDownloadAttachment, job.signal, setStatus)
        : new Blob([result.plan!.documents[0].text], { type: "text/markdown;charset=utf-8" });
      job.signal.throwIfAborted();
      downloadFile(blob, `${exportFileName(scope ? selected[0].title : collection.title)}.${format === "html" ? "html" : archive ? "zip" : "md"}`);
      setStatus("파일을 준비했습니다. 브라우저의 다운로드 목록을 확인해 주세요.");
    } catch (cause) {
      if (controller.current !== job) return;
      if (job.signal.aborted) setStatus("다운로드 준비를 취소했습니다.");
      else { setStatus(""); setError(`${cause instanceof Error ? cause.message : "파일을 만들지 못했습니다."} 준비된 파일은 내려받지 않았습니다. 다시 시도해 주세요.`); }
    } finally { if (controller.current === job) { controller.current = null; setActiveFormat(null); } }
  };
  return <section className={styles.workspace} aria-label="교안 다운로드">
    <button className={`ghost-button ${styles.back}`} onClick={onClose} type="button"><ChevronLeft aria-hidden="true" size={16} />교안 관리로 돌아가기</button>
    <header><h2>교안 다운로드</h2><p>{collection.title}</p></header>
    <div className={styles.content}>
      <label className={styles.scope}>다운로드 범위<select aria-label="다운로드 범위" disabled={busy} value={scope} onChange={event => { setScope(event.target.value); setError(""); setStatus(""); }}><option value="">교안 전체 · {chapters.length}개 챕터</option>{chapters.map((chapter, index) => <option key={chapter.id} value={chapter.id}>{index + 1}. {chapter.title}</option>)}</select></label>
      <div className={styles.description}><strong>{archive ? "챕터별 Markdown과 첨부 원본을 ZIP으로" : "챕터 본문을 Markdown 파일로"}</strong><p>{archive ? "이미지·영상은 본문에 들어간 위치에서 ZIP 안의 원본 파일을 참조합니다." : "첨부 파일이 없는 개별 챕터는 .md 파일 하나로 내려받습니다."}</p>
        {result.plan && <span>{selected.length}개 챕터 · 첨부 원본 {result.plan.assets.length}개{result.plan.assets.length > 0 && ` · 약 ${(result.plan.assets.reduce((sum, asset) => sum + asset.sizeBytes, 0) / 1024 / 1024).toFixed(1)}MiB`}</span>}
      </div>
      <p className={styles.note}>저장된 내용과 첨부 원본을 포함합니다. 초안·강사 전용 자료도 포함하며, 정답·채점 설정과 학생 답안·학습 기록은 제외합니다.</p>
      <details><summary data-disclosure="">다시 가져오거나 외부에서 볼 때</summary><ul><li>ZIP을 푼 뒤 .md 파일을 선택하면 챕터와 페이지로 다시 가져올 수 있습니다. 이미지·영상은 원본 파일을 본문에서 다시 삽입하고, 정답은 다시 설정해 주세요.</li><li>영상은 HTML을 지원하는 Markdown 뷰어나 ‘영상 열기’ 링크로 볼 수 있습니다. MOV 등은 뷰어와 코덱에 따라 재생이 달라질 수 있습니다.</li><li>첨부 원본은 한 번에 250MiB까지 준비할 수 있습니다. 큰 교안은 챕터별로 내려받아 주세요.</li></ul></details>
      {(error || result.error) && <p className={styles.error} role="alert">{error || result.error}</p>}
      {!chapters.length && <p>아직 다운로드할 챕터가 없습니다.</p>}
      <div className={styles.actions}><button className="primary-button" type="button" disabled={busy || !selected.length || !result.plan} onClick={() => void start()}><Download aria-hidden="true" size={16} />{activeFormat === "markdown" ? "파일 준비 중…" : error ? "다시 다운로드" : archive ? "ZIP 다운로드" : "Markdown 파일 다운로드"}</button>{busy && <button className="ghost-button" type="button" onClick={() => controller.current?.abort()}>준비 취소</button>}</div>
      {studio && <div className={styles.description}><strong>강사용 오프라인 HTML</strong><p>교안·퀴즈·Python을 인터넷 없이 열어 봅니다. 정답, 예시 코드 및 강사 전용 첨부를 포함합니다. 학생 작품·제출 기록과 강사 메모는 제외합니다.</p><button className="ghost-button" disabled={busy || !selected.length} type="button" onClick={() => void start("html")}><Download size={16} aria-hidden="true"/>{activeFormat === "html" ? "HTML 준비 중…" : "강사용 HTML 다운로드"}</button></div>}
      <p className={styles.status} role="status">{status}</p>
    </div>
  </section>;
}
