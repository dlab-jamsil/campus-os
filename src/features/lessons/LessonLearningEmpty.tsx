import { Link } from "react-router-dom";
import type { LessonCollection } from "../../entities/models";
import { useCollectionLinks } from "./useCollectionLinks";
import type { LessonCourseLinkAccess } from "./LessonCourseLinks";
import styles from "./LessonManagementShell.module.css";

export function LessonLearningEmpty({ collection, access }: { collection: LessonCollection; access?: LessonCourseLinkAccess }) {
  const links = useCollectionLinks(collection.id, access);
  if (collection.allStudents && collection.published) return <p>전체 학생에게 공개 중입니다. 아직 학습 기록이 없습니다.</p>;
  const connected = links.linked.length > 0;
  const visible = collection.published !== false && links.linked.some(link => link.studentDefault || link.openedClasses.length > 0);
  const destination = `/lessons?view=links&focus=${encodeURIComponent(collection.id)}${connected ? `&course=${encodeURIComponent(links.linked[0].courseId)}` : ""}`;
  return <section className={styles.empty} aria-label="학습 기록 안내"><h2>아직 학습 기록이 없습니다</h2><p>학생에게 교안이 보이려면 아래 조건을 확인해 주세요.</p>
    {links.loading ? <p role="status">공개 조건을 확인하고 있습니다.</p> : links.error ? <div role="alert">{links.error}<button className="ghost-button" onClick={links.retry}>다시 확인</button></div> : <>
      <div className={styles.check}><span className={styles.badge} data-ready={connected}>{connected ? "완료" : "필요"}</span><div><strong>과정에 연결</strong><p>{connected ? `연결된 과정 ${links.linked.length}개` : "교안을 사용할 과정에 연결해 주세요."}</p></div>{!connected && <Link className="ghost-button" to={destination}>과정에 연결하기</Link>}</div>
      <div className={styles.check}><span className={styles.badge} data-ready={visible}>{visible ? "완료" : "필요"}</span><div><strong>학생에게 공개</strong><p>게시 후 과정 수강생 공개 또는 반 공개를 설정해 주세요.</p></div>{!visible && <Link className="ghost-button" to={destination}>공개 설정 열기</Link>}</div>
      {connected && visible && <p>학생이 아직 열어보지 않았습니다</p>}
    </>}
  </section>;
}
