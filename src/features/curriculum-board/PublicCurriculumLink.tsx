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
    <div><strong>부모님용 공개 커리큘럼</strong><p>{published ? "로그인 없이 게시된 과정 안내를 볼 수 있습니다." : "초안을 저장하고 게시하면 이 주소에서 과정 안내를 볼 수 있습니다."}</p></div>
    <div className={styles.actions}><a className="ghost-button" href={path} target="_blank" rel="noreferrer">공개 페이지 열기</a><button className="ghost-button" type="button" onClick={() => void copy()}>주소 복사</button></div>
    <label className={styles.url}>공개 페이지 주소<input readOnly value={url} onFocus={event => event.currentTarget.select()} /></label>
    {message && <p className={styles.message} role="status">{message}</p>}
  </section>;
}
