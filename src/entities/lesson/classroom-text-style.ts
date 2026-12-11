export const classroomFonts = {
  sans: "var(--font-lesson)",
  serif: "Georgia, 'AppleMyungjo', serif",
  mono: "var(--font-code)",
};
export const styleTags = [
  "u",
  "sup",
  "sub",
  "key",
  "badge",
  "highlight",
  "ink",
  "font",
  "link",
] as const;
export type StyleTag = (typeof styleTags)[number];

export function safeLessonLink(value: string) {
  try {
    const url = new URL(value);
    return /^https?:$/.test(url.protocol) && !url.username && !url.password
      ? url.href
      : "";
  } catch {
    return "";
  }
}

export function styleAttributes(tag: StyleTag, value: string) {
  if (
    tag === "font" &&
    Object.prototype.hasOwnProperty.call(classroomFonts, value)
  )
    return {
      style: `font-family:${classroomFonts[value as keyof typeof classroomFonts]}`,
    };
  if ((tag === "highlight" || tag === "ink") && /^#[\da-f]{6}$/i.test(value))
    return { style: (tag === "ink" ? "color:" : "background-color:") + value };
  if (tag === "link")
    return {
      href: safeLessonLink(value),
      target: "_blank",
      rel: "noopener noreferrer",
    };
  return {};
}
