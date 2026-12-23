import { useEffect, useMemo, useRef, useState } from "react";
import { reportSectionsFingerprint as fingerprint } from "../../entities/report-template/lib/schema-fingerprint";
import type { ReportTemplateDetail, ReportTemplateSection } from "../../entities/report-template/models";

type Edit = { sections: ReportTemplateSection[]; base: string };

const draftOf = (detail: ReportTemplateDetail) => detail.versions.find((version) => version.status === "DRAFT") ?? null;

/**
 * The editor's copy of the server draft. A newer server draft replaces it only while it is unchanged, so a
 * 409 reload or another admin's save never discards what this admin typed. Blocks are compared in the stored
 * form (trimmed, sorted keys), and a successful save adopts the server's response as the new base.
 * Mount one per template (keyed).
 */
export function useTemplateDraft(detail: ReportTemplateDetail) {
  const serverDraft = draftOf(detail);
  const serverSections = serverDraft?.schema.sections ?? null;
  const serverPrint = fingerprint(serverSections);
  const [edit, setEdit] = useState<Edit | null>(() => serverSections ? { sections: serverSections, base: serverPrint } : null);
  const lastServer = useRef(serverPrint);

  useEffect(() => {
    if (lastServer.current === serverPrint) return;
    lastServer.current = serverPrint;
    setEdit((current) => {
      const local = current ? fingerprint(current.sections) : null;
      const untouched = !current || local === current.base || local === serverPrint;
      if (!untouched) return current;
      return serverSections ? { sections: serverSections, base: serverPrint } : null;
    });
  }, [serverPrint, serverSections]);

  const dirty = useMemo(() => edit !== null && fingerprint(edit.sections) !== serverPrint, [edit, serverPrint]);

  return {
    serverDraft,
    sections: edit?.sections ?? null,
    dirty,
    update: (change: (sections: ReportTemplateSection[]) => ReportTemplateSection[]) =>
      setEdit((current) => current ? { ...current, sections: change(current.sections) } : current),
    /** After a successful save the response becomes the base, unless the admin kept typing while it was sent. */
    acceptSaved: (sent: ReportTemplateSection[], saved: ReportTemplateDetail) => {
      const sections = draftOf(saved)?.schema.sections;
      if (!sections) return;
      const base = fingerprint(sections);
      lastServer.current = base;
      setEdit((current) => current && fingerprint(current.sections) === fingerprint(sent) ? { sections, base } : current);
    },
  };
}
