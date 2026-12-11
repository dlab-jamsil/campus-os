import keycap from "./LessonKeycap.module.css";
import { Mark } from "@tiptap/core";
import {
  styleAttributes,
  styleTags,
} from "../../entities/lesson/classroom-text-style";

export const classroomMarks = styleTags.map((tag) =>
  Mark.create({
    name: "classroom_" + tag,
    addAttributes: () => ({ value: { default: "", rendered: false } }),
    parseHTML: () => tag === "key" ? [{ tag: "kbd" }] : [],
    renderHTML({ mark }) {
      const element = (
        {
          key: "kbd",
          badge: "small",
          highlight: "mark",
          ink: "span",
          font: "span",
          link: "a",
          sub: "sub",
          sup: "sup",
          u: "u",
        } as const
      )[tag];
      return [
        element,
        {
          ...styleAttributes(tag, mark.attrs.value),
          ...(tag === "key" ? { class: keycap.key } : {}),
          "data-classroom-mark": tag,
        },
        0,
      ];
    },
  }),
);
