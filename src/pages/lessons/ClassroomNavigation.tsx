import { ArrowLeft, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import book from "./ClassroomBook.module.css";

export function ClassroomNavigation({ student, tocOpen, onBack, onToggle }: {
  student: boolean;
  tocOpen: boolean;
  onBack: () => void;
  onToggle: () => void;
}) {
  const PanelIcon = tocOpen ? PanelLeftClose : PanelLeftOpen;
  return (
    <div className={book.navigation}>
      <IconButton label={student ? "내 수업" : "강의 목차로 돌아가기"} onClick={onBack}>
        <ArrowLeft aria-hidden="true" size={18} />
      </IconButton>
      <IconButton aria-controls="lesson-toc" aria-expanded={tocOpen}
        label={tocOpen ? "목차 닫기" : "목차 열기"} onClick={onToggle}>
        <PanelIcon aria-hidden="true" size={18} />
      </IconButton>
    </div>
  );
}
