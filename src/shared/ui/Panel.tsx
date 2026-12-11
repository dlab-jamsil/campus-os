import type { ReactNode } from "react";

export function PageGrid({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  return <section className={wide ? "page-grid wide" : "page-grid"}>{children}</section>;
}

export function PanelHeading({ title }: { title: string }) {
  return (
    <div className="section-heading">
      <div><h3>{title}</h3></div>
    </div>
  );
}
