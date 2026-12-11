import { RecoverableVideo } from "../../shared/ui/RecoverableVideo";
import styles from "./PortfolioViewer.module.css";

export function PortfolioVideo({ url, label, onRefresh }: { url: string; label: string; onRefresh: () => void }) {
  return <RecoverableVideo url={url} label={label} className={styles.media} onRefresh={onRefresh}
    renderFailure={(_failure, retry) => <div role="alert"><p>첨부 파일을 불러오지 못했어요. 다시 불러오면 새로운 주소로 연결해요.</p><button className="ghost-button" type="button" onClick={retry}>첨부 다시 불러오기</button></div>} />;
}
