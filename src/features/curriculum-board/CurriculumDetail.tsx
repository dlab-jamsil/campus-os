import { Pencil } from "lucide-react";
import { IconButton } from "../../shared/ui/IconButton";
import { useState, type ReactNode } from "react";
import type { CurriculumBoard, CurriculumLinkedContest, CurriculumNodeId, CurriculumSchedule } from "../../entities/curriculum/models";
import { Modal } from "../../shared/ui/Modal";
import { CurriculumArtwork, curriculumImage } from "./CurriculumArtwork";
import styles from "./CurriculumDetail.module.css";
import { OptionalImage } from "../../shared/ui/OptionalImage";

const weekdays: Record<string, string> = { MONDAY: "월", TUESDAY: "화", WEDNESDAY: "수", THURSDAY: "목", FRIDAY: "금", SATURDAY: "토", SUNDAY: "일" };
const safeUrl = (url: string) => /^https?:\/\//i.test(url) ? url : undefined;
type Props = {
  showPublishedTimes?: boolean; showTimetable?: boolean; timetableLoading?: boolean; contestsLoading?: boolean; contestsError?: Error | null;
  board: CurriculumBoard; nodeId: CurriculumNodeId; timetable: CurriculumSchedule[]; timetableError?: Error | null;
  linkedContests: CurriculumLinkedContest[]; timetableNotice?: string; resources?: (lessons: boolean) => ReactNode; initialSection?: "lessons" | "content" | "timetable" | "contests";
  conditionEditor?: ReactNode;
  onClose: () => void; onEdit?: () => void;
};
export function CurriculumDetail({ resources, showPublishedTimes, conditionEditor, board, nodeId, showTimetable = true, timetableLoading, contestsLoading, contestsError, timetable, timetableError, linkedContests, timetableNotice, initialSection = "content", onClose, onEdit }: Props) {
  const course = board.content.courses.find(c => c.id === nodeId)!;
  const [section, setSection] = useState(!showTimetable && initialSection === "timetable" ? "content" : initialSection); const [stageIndex, setStageIndex] = useState(0);
  const stage = course.stages?.[stageIndex]; const shared = course.shared ? board.content.shared[course.shared] : null;
  const schedules = timetable.filter(row => row.nodeId === nodeId), contests = linkedContests.filter(c => c.nodeId === nodeId);
  const educationContests = course.competitions.flatMap(key => board.content.competitions[key] ? [{ key, ...board.content.competitions[key] }] : []);
  return <Modal className={styles.modal} title={course.title} onClose={onClose}>
    <div className={styles.toolbar}><nav aria-label="과정 상세 보기">{(["content", "timetable", "lessons", "contests"] as const).filter(tab => tab === "lessons" ? !!resources : showTimetable || tab !== "timetable").map(tab => <button aria-pressed={section === tab} onClick={() => setSection(tab)} type="button" key={tab}>{{ content: "배우는 내용", timetable: resources ? "수업" : "시간표", lessons: "교안", contests: "연계 대회" }[tab]}</button>)}</nav>{onEdit && <IconButton tone="primary" label="과정 편집" type="button" onClick={onEdit}><Pencil aria-hidden="true" size={18} /></IconButton>}</div>
    {section === "content" && conditionEditor}
    {section === "content" && <div className={styles.content}>
      {course.subtitle && <p className={styles.subtitle}>{course.subtitle}</p>}<p>{course.summary}</p>
      {course.details && (stage || course.topics) && <ul>{course.details.map((text, index) => <li key={index}>{text}</li>)}</ul>}
      {stage && course.topics && <section><h3>과정 전체 주제</h3><ul>{course.topics.map((text, index) => <li key={index}>{text}</li>)}</ul></section>}
      {course.tools && <div className={styles.tools}>{course.tools.map(tool => <figure key={tool.key}><OptionalImage src={curriculumImage(tool.image)} alt={tool.name} referrerPolicy="no-referrer" /><figcaption>사용 도구: {tool.name}</figcaption></figure>)}</div>}
      {shared && <section className={styles.shared}><h3>{shared.title}</h3><p>{shared.lead}</p><dl>{shared.points.map(([title, description], index) => <div key={index}><dt>{title}</dt><dd>{description}</dd></div>)}</dl></section>}
      {course.stages && course.stages.length > 0 && <nav className={styles.stages} aria-label="과정 단계">{course.stages.map((s, index) => <button key={index} type="button" aria-pressed={index === stageIndex} onClick={() => setStageIndex(index)}>{index + 1}. {s.name}</button>)}</nav>}
      <div className={styles.learning}>
        <section><h3>배우는 주제</h3>{course.curriculum && <p>{course.curriculum}</p>}<ul>{(stage?.topics ?? course.topics ?? course.details ?? course.lines).map((text, index) => <li key={index}>{text}</li>)}</ul>{stage?.image && <OptionalImage className={styles.stageImage} src={curriculumImage(stage.image)} alt={`${stage.name} 예시 코드`} referrerPolicy="no-referrer" />}</section>
        {(stage?.goals ?? course.points) && <section><h3>{stage ? stage.name : course.pointsTitle ?? "학습 목표"}</h3><ol start={stage ? 1 : course.pointsStart ?? 1}>{(stage?.goals ?? course.points ?? []).map(([title, description], index) => <li key={index}><strong>{title}</strong><p>{description}</p></li>)}</ol></section>}
      </div>
      {stage && course.points && <section><h3>{course.pointsTitle ?? "과정 전체 목표"}</h3><ol start={course.pointsStart ?? 1}>{course.points.map(([title, description], index) => <li key={index}><strong>{title}</strong><p>{description}</p></li>)}</ol></section>}
      {stage?.note && <p>{stage.note}</p>}{course.note && <p>{course.note}</p>}
      {stage?.illus && <CurriculumArtwork kind="stage" name={stage.illus} />}
      {course.levelUp.length > 0 && <section className={styles.levelUp}><h3>레벨업 조건</h3><ul>{course.levelUp.map((condition, index) => <li key={index}>{condition}</li>)}</ul></section>}
      {!stage && <section><h3>수업에서 이런 걸 만들어요</h3><CurriculumArtwork kind="course" name={course.id} /></section>}
      <section><h3>이어지는 과정</h3><ul>{board.layout.arrows.filter(a => a.from === nodeId).map(a => <li key={a.to}>{board.content.courses.find(c => c.id === a.to)?.title}{a.label ? ` · ${a.label}` : ""}</li>)}</ul>{!board.layout.arrows.some(a => a.from === nodeId) && <p>이후 학습은 선생님과 상담해 주세요.</p>}</section>
    </div>}
    {resources && ((section === "timetable" && !showPublishedTimes) || section === "lessons") && resources(section === "lessons")}
    {(!resources || showPublishedTimes) && showTimetable && section === "timetable" && <section className={styles.content}><h3>수업 시간표</h3><p>수업 시간은 등록한 반을 기준으로 안내합니다.</p>{timetableNotice && <p>{timetableNotice}</p>}{timetableLoading ? <p role="status">시간표를 불러오는 중입니다.</p> : timetableError ? <p role="alert">시간표를 불러오지 못했습니다. 보드에서 다시 불러와 주세요.</p> : schedules.length === 0 ? <p>현재 연결된 반의 수업 시간이 없습니다.</p> : <ul className={styles.schedules}>{schedules.map((row, index) => <li key={index}><strong>{weekdays[row.dayOfWeek]}요일 {row.startTime.slice(0, 5)} · {row.durationMinutes}분</strong><span>{row.courseName}</span><span>{row.startsOn} ~ {row.endsOn ?? "종료일 미정"} · {row.timezone}</span></li>)}</ul>}<p>{board.content.contactNote}</p></section>}
    {section === "contests" && <section className={styles.content}><h3>연계 대회</h3><p>과정과 별개로, 일정에 맞으면 어느 단계에서든 참가할 수 있습니다.</p>
      {educationContests.length > 0 && <ul className={styles.schedules} aria-label="과정에 안내된 대회">{educationContests.map(contest => <li key={contest.key}><strong>{contest.name}</strong><span>{contest.when}</span><p>{contest.note}</p></li>)}</ul>}
      {contestsLoading ? <p role="status">연결된 대회를 불러오는 중입니다.</p> : contestsError ? <p role="alert">연결된 대회를 불러오지 못했습니다. 보드에서 다시 불러와 주세요.</p> : contests.length > 0 ? <><h3>학원에서 연결한 대회</h3><ul className={styles.schedules}>{contests.map(contest => <li key={contest.contestId}><strong>{contest.name}</strong><p>{contest.summary}</p>{safeUrl(contest.officialUrl) && <a href={contest.officialUrl} target="_blank" rel="noreferrer">공식 안내 보기</a>}</li>)}</ul></> : educationContests.length === 0 && <p>연결된 공개 대회가 없습니다.</p>}
    </section>}
  </Modal>;
}
