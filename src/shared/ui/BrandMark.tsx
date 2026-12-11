import { brand } from "../config/brand";
import styles from "./BrandMark.module.css";

type Props = { className?: string; decorative?: boolean };

/** Academy logo from brand settings, or a text monogram when no logo URL is configured. */
export function BrandMark({ className, decorative = false }: Props) {
  const label = decorative ? "" : `${brand.name} 로고`;
  const classes = [styles.mark, className].filter(Boolean).join(" ");
  if (brand.logoUrl) return <img className={classes} src={brand.logoUrl} alt={label} />;
  return (
    <svg className={classes} viewBox="0 0 40 40" data-brand-mark="text" role={decorative ? undefined : "img"} aria-label={decorative ? undefined : label} aria-hidden={decorative || undefined} focusable="false">
      <rect className={styles.tile} width="40" height="40" />
      <text className={styles.letter} x="20" y="21" textAnchor="middle" dominantBaseline="middle" fontSize="20">{Array.from(brand.shortName)[0]}</text>
    </svg>
  );
}
