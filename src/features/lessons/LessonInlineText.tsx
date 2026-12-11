import keycap from "./LessonKeycap.module.css";
import { classroomFonts } from "../../entities/lesson/classroom-text-style";
import { parseLessonInline, type LessonInline } from "../../entities/lesson/inline-format";
import styles from "./LessonInlineText.module.css";

function render(nodes: LessonInline[]): React.ReactNode[] {
  return nodes.map((node, index) => {
    switch (node.type) {
      case "text": return node.text;
      case "code": return <code className={styles.code} key={index}>{node.text}</code>;
      case "bold": return <strong key={index}>{render(node.children)}</strong>;
      case "italic": return <em key={index}>{render(node.children)}</em>;
      case "strike": return <s key={index}>{render(node.children)}</s>;
      case "size": return <span style={{ fontSize: `${node.size! / 16}rem` }} key={index}>{render(node.children)}</span>;
      case "decoration": {
        const children = render(node.children);
        switch (node.tag) {
          case "link": return <a key={index} href={node.value} target="_blank" rel="noopener noreferrer">{children}</a>;
          case "key": return <kbd className={keycap.key} key={index}>{children}</kbd>;
          case "badge": return <small className={styles.badge} key={index}>{children}</small>;
          case "sup": return <sup key={index}>{children}</sup>;
          case "sub": return <sub key={index}>{children}</sub>;
          case "u": return <u key={index}>{children}</u>;
          case "highlight": return <mark key={index} style={{ backgroundColor: node.value }}>{children}</mark>;
          case "ink": return <span key={index} style={{ color: node.value }}>{children}</span>;
          case "font": return <span key={index} style={{ fontFamily: classroomFonts[node.value as keyof typeof classroomFonts] }}>{children}</span>;
        }
      }
      case "color": return <span className={styles[node.color!]} key={index}>{render(node.children)}</span>;
    }
  });
}

export function LessonInlineText({ text }: { text: string }) {
  return <span className={styles.text}>{render(parseLessonInline(text))}</span>;
}
