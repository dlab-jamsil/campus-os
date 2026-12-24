import { useId, useRef, useState, type FormEvent } from "react";
import { createReportBlock, exampleReportBlockTypes, exampleReportSections, reportBlockTypeInfo, reportLimits, reportPhaseLabels } from "../../entities/report-template/config";
import { reportPhases, type ReportPhase, type ReportTemplateDetail } from "../../entities/report-template/models";
import { useCommandFeedback } from "../../shared/lib/command-feedback";
import { DraftCancelButton, DraftModal } from "../../shared/ui/DraftModal";
import { describeTemplateFailure, type ReportTemplateAccess } from "./workspace";
import styles from "./CreateTemplateModal.module.css";

type Start = "example" | "single";

export function CreateTemplateModal({ create, initialPhase, onClose, onCreated }: {
  create: ReportTemplateAccess["commands"]["create"];
  initialPhase: ReportPhase;
  onClose: () => void;
  onCreated: (detail: ReportTemplateDetail) => void;
}) {
  const [name, setName] = useState("");
  const [phase, setPhase] = useState<ReportPhase>(initialPhase);
  const [start, setStart] = useState<Start>("example");
  const [nameError, setNameError] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const feedback = useCommandFeedback();
  const id = useId();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (create.isPending) return;
    if (!name.trim()) { setNameError("템플릿 이름을 입력해 주세요."); nameRef.current?.focus(); return; }
    setFailure(null);
    const sections = start === "example" ? exampleReportSections(phase) : [createReportBlock("TEXT", [])];
    try {
      const detail = await create.execute({ phase, name, schema: { sections } });
      onCreated(detail);
    } catch (cause) {
      const message = describeTemplateFailure(cause, "create");
      if (message) { feedback?.handled(cause); setFailure(message); }
    }
  };

  return <DraftModal draft={{ name, phase, start }} onClose={onClose} title="새 리포트 템플릿" className={styles.modal}>
    <form className={styles.form} onSubmit={submit} noValidate>
      <div className={styles.field}>
        <label htmlFor={`${id}-name`}>이름<span aria-hidden="true"> *</span></label>
        <input ref={nameRef} id={`${id}-name`} type="text" required maxLength={reportLimits.name} value={name} autoFocus
          aria-invalid={nameError ? true : undefined} aria-describedby={nameError ? `${id}-name-error` : undefined}
          onChange={(event) => { setName(event.target.value); setNameError(null); }} />
        {nameError && <p className={styles.error} id={`${id}-name-error`}>{nameError}</p>}
      </div>
      <div className={styles.field}>
        <label htmlFor={`${id}-phase`}>리포트 유형</label>
        <select id={`${id}-phase`} value={phase} onChange={(event) => setPhase(event.target.value as ReportPhase)}>
          {reportPhases.map((value) => <option key={value} value={value}>{reportPhaseLabels[value]}</option>)}
        </select>
      </div>
      <fieldset className={styles.starts}>
        <legend>시작할 구성</legend>
        <label className={styles.option}>
          <input type="radio" name={`${id}-start`} checked={start === "example"} onChange={() => setStart("example")} />
          <span><strong>예시 구성</strong><small>{exampleReportBlockTypes(phase).map((type) => reportBlockTypeInfo[type].label).join(", ")}</small></span>
        </label>
        <label className={styles.option}>
          <input type="radio" name={`${id}-start`} checked={start === "single"} onChange={() => setStart("single")} />
          <span><strong>글 입력 블록 하나</strong><small>필요한 블록을 직접 더해요.</small></span>
        </label>
      </fieldset>
      <p className={styles.note}>라벨은 블록 종류 이름으로 채워 둬요. 운영 문구가 정해지면 초안에서 바꾼 뒤 게시해 주세요.</p>
      {failure && <p className={styles.error} role="alert">{failure}</p>}
      <div className={styles.actions}>
        <DraftCancelButton />
        <button className="primary-button" type="submit" disabled={create.isPending}>{create.isPending ? "만드는 중…" : "초안 만들기"}</button>
      </div>
    </form>
  </DraftModal>;
}
