import { ChartNoAxesCombined, ExternalLink, FilePlus2, Link2 } from "lucide-react";
import { useSearchParams } from "react-router-dom";
import type { Lesson } from "../../entities/models";
import { IconButton } from "../../shared/ui/IconButton";
import { LearningSites } from "./LearningSites";
import styles from "./LessonLibraryTools.module.css";

type Props = {
  lessons: Lesson[];
  query?: string;
  onEdit?: (lesson: Lesson) => void;
  onLinks?: () => void;
  onProgress?: () => void;
  onRegister: () => void;
  onCreate: () => void;
};

export function LessonLibraryTools({ lessons, query, onEdit, onLinks, onProgress, onRegister, onCreate }: Props) {
  const [params] = useSearchParams();
  return <div className={styles.row}>
    {params.get("list") !== "external" && <LearningSites lessons={lessons} query={query} staff compact onEdit={onEdit} />}
    {onLinks && <IconButton label="교안 연결 관리" type="button" onClick={onLinks}><Link2 aria-hidden="true" size={17} /></IconButton>}
    {onEdit && <>
      {onProgress && <IconButton label="학습 현황" onClick={onProgress} type="button"><ChartNoAxesCombined aria-hidden="true" size={17} /></IconButton>}
      <IconButton label="외부 교안 등록" onClick={onRegister} type="button"><ExternalLink aria-hidden="true" size={17} /></IconButton>
      <IconButton label="교안 만들기" tone="primary" className="button-brand" onClick={onCreate} type="button"><FilePlus2 aria-hidden="true" size={17} /></IconButton>
    </>}
  </div>;
}
