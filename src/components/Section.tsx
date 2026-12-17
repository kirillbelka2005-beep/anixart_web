import type { ReactNode } from "react";
import ui from "./ui.module.scss";

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={ui.section}>
      <h2 className={ui.section_title}>{title}</h2>
      {children}
    </section>
  );
}
