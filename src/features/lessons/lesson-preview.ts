import createDOMPurify from "dompurify";

// Keep these rules local to the lesson renderer. Never mount student markup in the app.
const purifier = createDOMPurify(window);
purifier.addHook("uponSanitizeAttribute", (element, attribute) => {
  if (attribute.attrName === "href") {
    attribute.keepAttr = element.localName === "a" && attribute.attrValue.startsWith("#");
  }
  if (attribute.attrName === "src") {
    attribute.keepAttr = element.localName === "img" && /^data:image\//i.test(attribute.attrValue);
  }
});

const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'none'; frame-src 'none'; object-src 'none'">`;
const base = '<base href="about:srcdoc">';

export function lessonPreviewDocument(language: "html" | "css", code: string) {
  // CSS is text, not HTML. A literal '<' must not end the style element.
  if (language === "css") return `${policy}<style>${code.replace(/<(?=\/style)/gi, "\\3c ")}</style><main>CSS 미리보기</main>`;
  const html = purifier.sanitize(code, {
    WHOLE_DOCUMENT: true,
    USE_PROFILES: { html: true },
    FORBID_TAGS: ["base", "meta", "link", "iframe", "object", "embed", "template", "script"],
    FORBID_ATTR: ["action", "formaction", "target", "formtarget", "ping", "download", "srcset", "poster", "background", "autofocus"],
  });
  return policy + base + html;
}
