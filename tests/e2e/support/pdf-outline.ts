// Minimal reader for the uncompressed outline Chromium writes with page.pdf({ outline: true, tagged: true }).
// Each printed heading becomes a bookmark with its page and top position, so a test can tell
// which headings reached paper and where each one starts. Hidden headings get no bookmark.
export type PdfHeading = { title: string; depth: number; page: number; top: number };
export type PdfOutline = { pageCount: number; pageHeight: number; headings: PdfHeading[]; hasLinks: boolean };

function decodeTitle(raw: string) {
  const hex = /^<FEFF([0-9A-F]*)>$/i.exec(raw.trim());
  if (!hex) return raw.trim().replace(/^\(|\)$/g, "");
  let title = "";
  for (let i = 0; i < hex[1].length; i += 4) title += String.fromCharCode(parseInt(hex[1].slice(i, i + 4), 16));
  return title;
}

export function readPdfOutline(pdf: Buffer): PdfOutline {
  const text = pdf.toString("latin1");
  const object = (id: string) => new RegExp(`\\n${id} 0 obj\\n([\\s\\S]*?)endobj`).exec(text)?.[1] ?? "";
  const kids = /\/Type \/Pages\s*\/Count \d+\s*\/Kids \[([^\]]*)\]/.exec(text)?.[1] ?? "";
  const pages = [...kids.matchAll(/(\d+) 0 R/g)].map(match => match[1]);
  const box = /\/MediaBox \[0 0 ([\d.]+) ([\d.]+)\]/.exec(text);
  const headings: PdfHeading[] = [];
  const walk = (id: string | undefined, depth: number) => {
    while (id) {
      const entry = object(id);
      const dest = /\/Dest \[(\d+) 0 R \/XYZ [\d.]+ ([\d.]+)/.exec(entry);
      headings.push({ title: decodeTitle(/\/Title (<[^>]*>|\([^)]*\))/.exec(entry)?.[1] ?? ""), depth, page: dest ? pages.indexOf(dest[1]) + 1 : 0, top: dest ? Number(dest[2]) : 0 });
      walk(/\/First (\d+) 0 R/.exec(entry)?.[1], depth + 1);
      id = /\/Next (\d+) 0 R/.exec(entry)?.[1];
    }
  };
  const root = /\/Type \/Outlines\s*\/First (\d+) 0 R/.exec(text)?.[1];
  walk(root, 1);
  return { pageCount: pages.length, pageHeight: box ? Number(box[2]) : 0, headings, hasLinks: /\/URI\s*\(/.test(text) || /\/S \/URI/.test(text) };
}
