import { useEffect, useMemo, useRef, useState } from "react";
import type { ReportTemplateDetail, ReportTemplateSection } from "../../entities/report-template/models";

type Edit = { sections: ReportTemplateSection[]; base: string };

const serialize = (sections: ReportTemplateSection[] | null) => JSON.stringify(sections);

/**
 * The editor's copy of the server draft. A newer server draft replaces it only while it is unchanged, so a
 * 409 reload or another admin's save never discards what this admin typed. Mount one per template (keyed).
 */
export function useTemplateDraft(detail: ReportTemplateDetail) {
  const serverDraft = detail.versions.find((version) => version.status === "DRAFT") ?? null;
  const serverSections = serverDraft?.schema.sections ?? null;
  const serverJson = serialize(serverSections);
  const [edit, setEdit] = useState<Edit | null>(() => serverSections ? { sections: serverSections, base: serverJson } : null);
  const lastServer = useRef(serverJson);

  useEffect(() => {
    if (lastServer.current === serverJson) return;
    lastServer.current = serverJson;
    setEdit((current) => {
      const local = current ? serialize(current.sections) : null;
      const untouched = !current || local === current.base || local === serverJson;
      if (!untouched) return current;
      return serverSections ? { sections: serverSections, base: serverJson } : null;
    });
  }, [serverJson, serverSections]);

  const dirty = useMemo(() => edit !== null && serialize(edit.sections) !== serverJson, [edit, serverJson]);

  return {
    serverDraft,
    sections: edit?.sections ?? null,
    dirty,
    update: (change: (sections: ReportTemplateSection[]) => ReportTemplateSection[]) =>
      setEdit((current) => current ? { ...current, sections: change(current.sections) } : current),
  };
}
