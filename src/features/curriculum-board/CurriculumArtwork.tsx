import { useId } from "react";
import artwork from "../../entities/curriculum/assets/artwork.json";
import styles from "./CurriculumArtwork.module.css";
import { brandAssetUrl } from "../../shared/config/brand";

/** A fixed, reviewed illustration map; API strings can only select an existing key. */
export function CurriculumArtwork({ kind, name }: { kind: "stage" | "course"; name: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const key = `${kind}-${name}`;
  if (!Object.prototype.hasOwnProperty.call(artwork, key)) return null;
  const html = artwork[key as keyof typeof artwork]
    .replace(/id="(ia[a-z]*)"/g, `id="$1-${id}"`)
    .replace(/url\(#(ia[a-z]*)\)/g, `url(#$1-${id})`);
  return <div className={styles.artwork} data-curriculum-artwork={key} dangerouslySetInnerHTML={{ __html: html }} />;
}

// Tool and character art is not shipped with the app; it comes from the brand asset base when configured.
const images: Record<string, string | undefined> = Object.fromEntries(["3in_all", "entry", "scratch", "codiny"].map(name => [`chars/${name}.png`, brandAssetUrl(`images/curriculum/${name}.png`)]));
export function curriculumImage(source: string | null) {
  if (!source) return undefined;
  if (Object.prototype.hasOwnProperty.call(images, source)) return images[source];
  try { const url = new URL(source); return url.protocol === "https:" && !url.username && !url.password ? url.href : undefined; }
  catch { return undefined; }
}
