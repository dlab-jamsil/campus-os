import { parentCampusContact } from "../../entities/parent/config";
import styles from "./ParentContact.module.css";

export function ParentContact({ message = "링크가 열리지 않거나 보강 일정이 필요하면 학원으로 연락해 주세요." }: { message?: string }) {
  return <section className={styles.contact} aria-label="학원에 문의"><h2>학원에 문의</h2><p>{message}</p>{parentCampusContact.address && <p>{parentCampusContact.address}</p>}{(parentCampusContact.phone || parentCampusContact.kakaoHref) && <div>{parentCampusContact.phone && <a href={parentCampusContact.phoneHref}>{parentCampusContact.phone}</a>}{parentCampusContact.kakaoHref && <a href={parentCampusContact.kakaoHref} target="_blank" rel="noreferrer noopener">카카오톡 문의</a>}</div>}</section>;
}
