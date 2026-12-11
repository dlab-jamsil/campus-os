import { createContext, useContext } from "react";
import { lessonFieldKey, type LessonValidationIssue } from "../../entities/lesson/lesson-validation";
import styles from "./LessonValidation.module.css";

export const LessonValidationContext = createContext<{ issues: LessonValidationIssue[]; unitIndex: number }>({ issues: [], unitIndex: 0 });
export function useLessonFields(prefix = "") {
  const { issues, unitIndex } = useContext(LessonValidationContext);
  return (name: string, chapter = false) => {
    const field = prefix + name;
    const key = chapter ? field : lessonFieldKey(unitIndex, field);
    const issue = issues.find(item => item.key === key);
    const id = `lesson-error-${key}`;
    return {
      props: { "aria-invalid": issue ? true : undefined, "aria-describedby": issue ? id : undefined, "data-lesson-field": key },
      error: issue ? <small className={styles.fieldError} id={id} tabIndex={-1} data-lesson-field={key}>{issue.message}</small> : null,
    };
  };
}
