import { Download } from "lucide-react";
import { IconButton } from "../../../shared/ui/IconButton";
import { useUnsavedChanges } from "../../../shared/ui/useUnsavedChanges";
import { useEffect, useRef, useState } from "react";
import {
  type StudioApi,
  type StudioWork as Work,
  type WorkPlan,
  type StudioTemplate,
  studioMethods,
  studioStatus,
} from "../../../entities/lesson/classroom-studio";
import { LessonCodeEditor } from "../LessonCodeEditor";
import { SketchBoard } from "./SketchBoard";
import { WorkFeedbackPanel } from "./WorkFeedbackPanel";
import { WorkPlanForm } from "./WorkPlanForm";
import { downloadPlan } from "./plan-download";
import { ProjectRun } from "./ProjectRun";
import styles from "./Studio.module.css";

type Props = {
  api: StudioApi;
  initial: Work;
  template?: StudioTemplate;
  owner: boolean;
  staff: boolean;
  gallery: boolean;
  pinned: boolean;
  units: Map<string, string>;
  onUnit: (id: string) => void;
  onRefresh: () => Promise<void>;
  onPin: () => Promise<void>;
  onBack: () => void;
  onExample: (work: Work, copy: boolean) => Promise<void>;
};
export function StudioWork({
  api,
  initial,
  template,
  owner,
  staff,
  gallery,
  pinned,
  units,
  onUnit,
  onRefresh,
  onPin,
  onBack,
  onExample,
}: Props) {
  const [work, setWork] = useState(initial);
  const [draft, setDraft] = useState(initial.plan);
  const model = useRef({ draft: initial.plan, saved: initial.plan, work: initial });
  const pending = useRef<Promise<void> | undefined>(undefined);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const guard = useRef(false);
  const [step, setStep] = useState("기획서");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const editable = owner && !gallery;
  const shown = (gallery ? work.publication : draft) ?? draft;
  const variant = template?.definition.cats[work.method];
  const related = new Set([
    ...(variant?.required ?? []),
    ...(variant?.optional ?? []),
    ...(work.feedback?.required ?? []),
    ...(work.feedback?.optional ?? []),
  ]);
  function accept(next: Work) {
    model.current.work = next;
    setWork(next);
  }
  function flush(): Promise<void> {
    if (pending.current) return pending.current;
    const state = model.current;
    if (state.draft === state.saved) return Promise.resolve();
    const save = async () => {
      while (state.draft !== state.saved) {
        const writing = state.draft;
        const next = await api.save(state.work.id, "plan", state.work.version, writing);
        state.saved = writing;
        accept(next);
      }
      setMessage("저장됨");
      setError("");
    };
    pending.current = save().finally(() => {
      pending.current = undefined;
    });
    return pending.current;
  }
  function change(patch: Partial<WorkPlan>) {
    const next = { ...model.current.draft, ...patch };
    model.current.draft = next;
    setDraft(next);
    setMessage("저장 대기 중");
  }
  const saveRef = useRef(flush);
  saveRef.current = flush;
  useEffect(() => {
    if (!editable || draft === model.current.saved) return;
    const timer = window.setTimeout(
      () => void saveRef.current().catch((e) => setError(String(e.message || e))),
      600,
    );
    return () => clearTimeout(timer);
  }, [draft, editable]);
  useUnsavedChanges(
    editable && draft !== model.current.saved,
    () => model.current.draft !== model.current.saved,
  );
  async function action(run: () => Promise<void>) {
    if (guard.current) return;
    guard.current = true;
    setBusy(true);
    setError("");
    try {
      await flush();
      await run();
    } catch (e) {
      setError(e instanceof Error ? e.message : "변경을 저장하지 못했습니다.");
    } finally {
      guard.current = false;
      setBusy(false);
    }
  }
  const publish = (verb: "publish" | "withdraw") =>
    action(async () => {
      accept(await api.save(work.id, verb, model.current.work.version, {}));
      await onRefresh();
      setMessage(verb === "publish" ? "갤러리에 공개했습니다." : "공개를 회수했습니다.");
    });
  const unitLinks = (ids: string[]) =>
    ids.map((id) => (
      <button key={id} type="button" onClick={() => void action(async () => onUnit(id))}>
        {units.get(id) ?? "연결된 강의"}
      </button>
    ));
  return (
    <article className={styles.work}>
      <div className={styles.row}>
        <button type="button" onClick={() => void action(async () => onBack())}>
          목록으로
        </button>
        <span role="status">{message}</span>
      </div>
      <header>
        <small>
          {studioMethods[work.method]} · {work.author}
        </small>
        <h1>{shown.title}</h1>
      </header>
      {error && (
        <p role="alert">
          {error} <button onClick={() => void action(async () => {})}>저장 다시 시도</button>
        </p>
      )}
      <div className={styles.subnav} aria-label="작품 작업 단계">
        {(gallery ? ["기획서", "코드"] : ["기획서", "스케치", "코드", "강의·피드백"]).map((s) => (
          <button type="button" key={s} aria-pressed={s === step} onClick={() => setStep(s)}>
            {s}
          </button>
        ))}
      </div>
      {step === "기획서" && (
        <WorkPlanForm
          draft={draft}
          shown={shown}
          editable={editable}
          change={change}
          lessons={[...related].map((id) => units.get(id) ?? id)}
        />
      )}
      {step === "스케치" &&
        (editable ? (
          <SketchBoard plan={draft} change={change} />
        ) : shown.sketch ? (
          <img alt="작품 스케치" src={shown.sketch} />
        ) : (
          <p>등록된 스케치가 없습니다.</p>
        ))}
      {step === "코드" && (
        <>
          <LessonCodeEditor
            language="python"
            value={shown.code ?? ""}
            readOnly={!editable}
            onChange={(code) => change({ code })}
          />
          {["ai", "streamlit"].includes(work.method) ? (
            <p>이 방식은 코드를 내려받아 자신의 실행 환경에서 실행합니다.</p>
          ) : (
            <ProjectRun code={shown.code ?? ""} />
          )}
          <IconButton label="Python 파일 다운로드"
            type="button"
            onClick={() => downloadPlan({ ...draft, code: shown.code ?? "" }, "code", [])}
          ><Download aria-hidden="true" size={18} /></IconButton>
        </>
      )}
      {step === "강의·피드백" && (
        <WorkFeedbackPanel
          plan={draft}
          feedback={work.feedback}
          staff={staff}
          editable={editable}
          busy={busy}
          change={change}
          units={units}
          related={unitLinks([...related])}
          save={(feedback) =>
            action(async () => {
              accept(await api.save(work.id, "feedback", model.current.work.version, feedback));
              setMessage("피드백 저장됨");
            })
          }
        />
      )}
      {editable && (
        <div className={styles.form}>
          <label>
            작품 상태
            <select
              value={draft.status}
              onChange={(e) => change({ status: e.target.value as WorkPlan["status"] })}
            >
              {Object.entries(studioStatus).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <div className={styles.actions}>
            <button
              disabled={busy}
              onClick={() =>
                void action(async () => {
                  await onPin();
                  setMessage("대표 작품을 변경했습니다.");
                })
              }
            >
              {pinned ? "대표 작품 해제" : "대표 작품으로"}
            </button>
            <button disabled={busy || !draft.title.trim()} onClick={() => void publish("publish")}>
              {work.publication ? "공개본 업데이트" : "갤러리에 공개"}
            </button>
            <button disabled={busy} onClick={() => setConfirmDelete(!confirmDelete)}>
              작품 삭제
            </button>
            {confirmDelete && (
              <button
                disabled={busy}
                onClick={() =>
                  void action(async () => {
                    await api.remove(work.id, model.current.work.version);
                    await onRefresh();
                    onBack();
                  })
                }
              >
                이 작품 삭제 확인
              </button>
            )}
          </div>
        </div>
      )}
      {(owner || staff) && work.publication && (
        <button disabled={busy} onClick={() => void publish("withdraw")}>
          공개 회수
        </button>
      )}
      {gallery && staff && work.publication && (
        <div className={styles.actions}>
          <button
            disabled={busy}
            onClick={() =>
              void action(async () => {
                await onExample(work, false);
                setMessage("대표 예시를 변경했습니다.");
              })
            }
          >
            대표 예시 지정·해제
          </button>
          <button
            disabled={busy}
            onClick={() =>
              void action(async () => {
                await onExample(work, true);
                setMessage("프로젝트 교재를 만들었습니다.");
              })
            }
          >
            이 작품으로 프로젝트 교재 만들기
          </button>
        </div>
      )}
    </article>
  );
}
