import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { reportPhases } from "../../entities/report-template/models";
import { AsyncStateNotice } from "../../shared/ui/AsyncStateNotice";
import { LoadingSkeleton } from "../../shared/ui/LoadingSkeleton";
import { CreateTemplateModal } from "./CreateTemplateModal";
import { TemplateEditor } from "./TemplateEditor";
import { TemplateList } from "./TemplateList";
import type { ReportTemplateAccess } from "./workspace";
import styles from "./ReportTemplatesPanel.module.css";

/**
 * Template list and editor. The selected template lives in the `template` query so back/forward and reload
 * restore it; on narrow screens choosing a template replaces the list with the editor.
 */
export function ReportTemplatesPanel({ access }: { access: ReportTemplateAccess }) {
  const { templates, detail } = access.query;
  const [params, setParams] = useSearchParams();
  const [creating, setCreating] = useState(false);
  const [created, setCreated] = useState<string | null>(null);
  const requested = params.get("template");
  const ordered = useMemo(() => reportPhases.flatMap((phase) => templates.data.filter((template) => template.phase === phase)), [templates.data]);
  const selectedId = requested && ordered.some((template) => template.id === requested) ? requested : ordered[0]?.id ?? null;
  const selected = ordered.find((template) => template.id === selectedId) ?? null;
  const { activate } = templates;
  const { select } = detail;

  useEffect(() => { activate(); }, [activate]);
  useEffect(() => { select(selectedId); }, [select, selectedId]);

  const choose = (id: string | null) => setParams((current) => {
    const next = new URLSearchParams(current);
    if (id) next.set("template", id); else next.delete("template");
    return next;
  });
  // 작성 창이 닫혀 작성 중 보호가 풀린 뒤에 새 템플릿으로 이동한다.
  useEffect(() => {
    if (creating || !created) return;
    choose(created);
    setCreated(null);
  });

  if (templates.error && !templates.loaded) return <AsyncStateNotice error={templates.error} isLoading={false} isPending={false} onRetry={templates.retry} message="리포트 템플릿 목록을 불러오지 못했어요." />;
  if (!templates.loaded) return <LoadingSkeleton label="리포트 템플릿을 불러오는 중" rows={4} />;

  const editorDetail = detail.data && detail.data.template.id === selectedId ? detail.data : null;
  return <div className={styles.layout} data-has-selection={requested && selected ? "" : undefined} data-empty={selected ? undefined : ""}>
    <TemplateList templates={ordered} selectedId={selectedId} onCreate={() => setCreating(true)} />
    <div className={styles.workspace}>
      {!selected ? <div className={styles.empty}>
        <h2>아직 리포트 템플릿이 없어요</h2>
        <p>학기 초, 중간, 마무리 리포트에 들어갈 블록과 순서를 정해 두면 강사가 같은 구성으로 리포트를 써요.</p>
        <p>운영 문구가 정해지기 전이라면 새 템플릿을 예시 구성으로 만들고, 라벨과 도움말은 나중에 바꿔도 돼요.</p>
      </div>
        : editorDetail ? <TemplateEditor key={editorDetail.template.id} detail={editorDetail} commands={access.commands} fallbackId={ordered[0]?.id ?? null} onBack={() => choose(null)} />
        : detail.error ? <AsyncStateNotice error={detail.error} isLoading={false} isPending={false} onRetry={detail.retry} message={`${selected.name} 템플릿을 불러오지 못했어요.`} />
        : <LoadingSkeleton label={`${selected.name} 템플릿을 불러오는 중`} rows={5} />}
    </div>
    {creating && <CreateTemplateModal create={access.commands.create} initialPhase={selected?.phase ?? "BEGINNING"}
      onClose={() => setCreating(false)} onCreated={(next) => { setCreating(false); setCreated(next.template.id); }} />}
  </div>;
}
