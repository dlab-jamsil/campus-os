import { Copy } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { useState } from "react";
import styles from "./PublicCurriculumLink.module.css";
import { brandPublicOrigin } from "../../shared/config/brand";

export function PublicCurriculumLink({ path, published }: { path: string; published: boolean }) {
  const [message, setMessage] = useState("");
  const url = new URL(path, brandPublicOrigin()).href;
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setMessage("공개 페이지 주소를 복사했습니다."); }
    catch { setMessage("복사하지 못했습니다. 아래 주소를 선택해 복사해 주세요."); }
  };
  return <section className={styles.share} aria-label="부모님용 공개 커리큘럼">
    <div><strong>부모님용 공개 커리큘럼</strong>{!published && <p>초안을 저장하고 게시하면 공개됩니다.</p>}</div>
    <div className={styles.actions}><a className="ghost-button" href={path} target="_blank" rel="noreferrer">공개 페이지 열기</a><IconButton label="주소 복사" type="button" onClick={() => void copy()}><Copy aria-hidden="true" size={17} /></IconButton></div>
    {message.startsWith("복사하지") && <label className={styles.url}>공개 페이지 주소<input readOnly value={url} onFocus={event => event.currentTarget.select()} /></label>}
    {message && <p className={styles.message} role="status">{message}</p>}
  </section>;
}
