import { Download } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { LESSON_MARKDOWN_TEMPLATE } from "../../entities/lesson/markdown-format";
import { downloadFile } from "../../shared/lib/download-file";
import styles from "./LessonMarkdownGuide.module.css";

export function LessonMarkdownGuide() {
  return <section className={styles.guide} aria-label="Markdown 작성 양식">
    <div className={styles.heading}><h3>파일은 챕터로, 제목은 페이지로</h3><IconButton label="양식 다운로드" type="button" onClick={() => downloadFile(new Blob([LESSON_MARKDOWN_TEMPLATE], { type: "text/markdown;charset=utf-8" }), "교안-작성-양식.md")}><Download aria-hidden="true" size={18} /></IconButton></div>
    <dl className={styles.rules}>
      <div><dt>파일 1개</dt><dd>챕터 1개로 등록</dd></div>
      <div><dt><code># 제목</code></dt><dd>챕터 이름</dd></div>
      <div><dt><code>## 제목</code></dt><dd>새 페이지 시작</dd></div>
      <div><dt><code>### 제목</code></dt><dd>페이지 안의 소제목</dd></div>
    </dl>
    <p>예를 들어 파일 3개를 선택하면 챕터 3개가 생깁니다. 아래 양식은 챕터 1개, 페이지 2개로 등록됩니다.</p>
    <details><summary data-disclosure>작성 예시와 지원 형식</summary>
      <pre tabIndex={0} aria-label="Markdown 작성 예시"><code>{LESSON_MARKDOWN_TEMPLATE}</code></pre>
      <ul><li>본문, 목록, 코드 예시와 안내문을 가져올 수 있습니다. 코드 안의 제목은 페이지를 나누지 않습니다.</li><li>첫 <code># 제목</code>이 없으면 파일명을 챕터명으로 사용합니다. 첫 페이지 제목 앞의 본문은 별도 첫 페이지가 됩니다.</li><li>파일을 선택한 뒤 페이지 나누기를 끄면 챕터당 한 페이지로 가져옵니다.</li><li>이미지·영상 파일은 본문에서 다시 업로드해 주세요. 파일 경로와 HTML·표는 원문 텍스트로 가져옵니다.</li><li>내려받은 ZIP은 먼저 압축을 풀고 <code>.md</code> 파일만 선택하세요. 객관식·단답형 정답은 등록 전에 미리보기에서 설정하고, 코드 채점 조건은 등록 후 설정합니다.</li></ul>
    </details>
    <p className={styles.limit}>한 번에 30개 파일 · 파일당 1MiB · 챕터당 100페이지 · 페이지당 100블록</p>
  </section>;
}
