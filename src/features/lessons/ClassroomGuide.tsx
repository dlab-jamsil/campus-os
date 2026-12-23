import { Copy, Pencil } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { useState } from "react";
import type { StudioApi, UnitGuide } from "../../entities/lesson/classroom-studio";
import { DraftModal } from "../../shared/ui/DraftModal";
import { HighlightedLessonCode } from "./HighlightedLessonCode";
import styles from "./ClassroomGuide.module.css";

export function ClassroomGuide({
  api,
  unit,
  editable,
}: {
  api: StudioApi;
  unit: string;
  editable: boolean;
}) {
  const [open, setOpen] = useState(false),
    [editing, setEditing] = useState(false),
    [busy, setBusy] = useState(false);
  const [original, setOriginal] = useState<UnitGuide>();
  const [guide, setGuide] = useState<UnitGuide>(),
    [error, setError] = useState(""),
    [status, setStatus] = useState("");
  const load = async () => {
    setOpen(true);
    setEditing(false);
    setError("");
    setStatus("");
    setGuide(undefined);
    setBusy(true);
    try {
      setGuide(await api.guide(unit));
    } catch (e) {
      setError(e instanceof Error ? e.message : "해설을 불러오지 못했습니다.");
    } finally {
      setBusy(false);
    }
  };
  const close = () => {
    if (!busy) setOpen(false);
  };
  return (
    <>
      <button className="ghost-button" type="button" onClick={() => void load()}>
        해설 보기
      </button>
      {open && (
        <DraftModal draft={editing && JSON.stringify(guide) !== JSON.stringify(original)} dismissible={!busy} title="페이지 해설" onClose={close}>
          <div className={styles.guide}>
            {busy && <p role="status">처리 중…</p>}
            {error && <p role="alert">{error}</p>}
            {guide &&
              (editing ? (
                <>
                  <label>
                    학생에게 보여 줄 해설
                    <textarea
                      rows={5}
                      value={guide.explanation}
                      onChange={(e) => setGuide({ ...guide, explanation: e.target.value })}
                    />
                  </label>
                  <label>
                    예시 코드
                    <textarea
                      rows={6}
                      value={guide.sampleCode}
                      onChange={(e) => setGuide({ ...guide, sampleCode: e.target.value })}
                    />
                  </label>
                  <label>
                    강사 전용 메모
                    <textarea
                      value={guide.instructorNote}
                      onChange={(e) => setGuide({ ...guide, instructorNote: e.target.value })}
                    />
                  </label>
                  <label>
                    <span>
                      <input
                        type="checkbox"
                        checked={guide.afterAttempt}
                        onChange={(e) => setGuide({ ...guide, afterAttempt: e.target.checked })}
                      />{" "}
                      문제를 제출한 학생에게 해설 열기
                    </span>
                  </label>
                  <button
                    className="primary-button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        setGuide(await api.saveGuide(unit, guide));
                        setEditing(false);
                        setStatus("저장됨");
                        setError("");
                      } catch (e) {
                        setError(e instanceof Error ? e.message : "저장 실패");
                      } finally {
                        setBusy(false);
                      }
                    }}
                  >
                    해설 저장
                  </button>
                </>
              ) : (
                <>
                  {guide.explanation && <p>{guide.explanation}</p>}
                  {guide.sampleCode && (
                    <>
                      <pre>
                        <HighlightedLessonCode code={guide.sampleCode} language="python" />
                      </pre>
                      <IconButton label="예시 코드 복사"

                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(guide.sampleCode);
                            setStatus("코드를 복사했습니다.");
                          } catch {
                            setError("코드를 선택해 복사해 주세요.");
                          }
                        }}
                      ><Copy aria-hidden="true" size={18} /></IconButton>
                    </>
                  )}
                  {!guide.explanation && !guide.sampleCode && <p>등록된 해설이 없습니다.</p>}
                  {editable && guide.instructorNote && (
                    <details>
                      <summary data-disclosure="">강사 전용 메모</summary>
                      <p>{guide.instructorNote}</p>
                    </details>
                  )}
                  {editable && (
                    <IconButton label="해설 편집" onClick={() => { setOriginal(guide); setEditing(true); }}><Pencil aria-hidden="true" size={18} /></IconButton>
                  )}
                </>
              ))}
            {status && <span role="status">{status}</span>}
          </div>
        </DraftModal>
      )}
    </>
  );
}
