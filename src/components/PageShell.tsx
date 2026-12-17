import type { ReactNode } from "react";
import ui from "./ui.module.scss";

export function PageShell({ children, className }: { children: ReactNode; className?: string }) {
  return <main className={className ? `${ui.page} ${className}` : ui.page}>{children}</main>;
}
