import { ReleaseCard } from "@/components/ReleaseCard";
import type { ReleaseSummary } from "@/lib/anixart/types";
import ui from "@/components/ui.module.scss";

type ReleaseSectionProps = {
  title: string;
  items: ReleaseSummary[];
};

export function ReleaseSection({ title, items }: ReleaseSectionProps) {
  if (items.length === 0) return null;
  return (
    <section className={ui.section}>
      <h2 className={ui.section_title}>{title}</h2>
      <div className={ui.row}>
        {items.map((release) => (
          <ReleaseCard key={release.id} release={release} />
        ))}
      </div>
    </section>
  );
}