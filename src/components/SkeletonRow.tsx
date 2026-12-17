import ui from "./ui.module.scss";

export function SkeletonRow({ count = 6 }: { count?: number }) {
  return (
    <div className={ui.row}>
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className={ui.skeleton_card}>
          <div className={`${ui.skeleton} ${ui.skeleton_poster}`} />
          <div className={`${ui.skeleton} ${ui.skeleton_line}`} />
        </div>
      ))}
    </div>
  );
}
