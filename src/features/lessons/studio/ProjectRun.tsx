import { useState } from "react";
import styles from "./Studio.module.css";

export function ProjectRun({ code }: { code: string }) {
  const [run, setRun] = useState<{ html: string; code: string; id: number }>();
  const [error, setError] = useState("");
  return (
    <section>
      <div className={styles.actions}>
        <button
          type="button"
          disabled={!code.trim()}
          onClick={async () => {
            try {
              const { frame } = await import("./runtime/frame");
              setRun({ html: frame, code, id: Date.now() });
              setError("");
            } catch {
              setError("실행기를 불러오지 못했습니다. 다시 시도해 주세요.");
            }
          }}
        >
          {run ? "다시 실행" : "코드 실행"}
        </button>
        {run && (
          <button type="button" onClick={() => setRun(undefined)}>
            실행창 닫기
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      {run && (
        <iframe
          key={run.id}
          className={styles.runtime}
          title="프로젝트 실행창"
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          srcDoc={run.html}
          onLoad={(event) => event.currentTarget.contentWindow?.postMessage({ code: run.code }, "*")}
        />
      )}
    </section>
  );
}
