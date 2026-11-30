import type { GamifyActivity, GamifyActivityDay } from "@/app/actions/gamify-dashboard";

function intensityColor(count: number): string {
  if (count <= 0) return "var(--gb-track-bg)";
  if (count === 1) return "color-mix(in srgb, var(--gb-cyan) 35%, var(--gb-track-bg))";
  if (count <= 3) return "color-mix(in srgb, var(--gb-cyan) 65%, var(--gb-track-bg))";
  return "var(--gb-cyan)";
}

function dayTitle(d: GamifyActivityDay, loggable: boolean): string {
  const base = `${d.date} — ${d.count} quest${d.count === 1 ? "" : "s"} done`;
  return loggable ? `${base} (click to log missed quests)` : base;
}

export function StreakHeatmap({
  activity,
  loggableDates,
  onLogDay,
}: {
  activity: GamifyActivity;
  /** Past days that quests can still be logged for (newest first). */
  loggableDates: string[];
  onLogDay: (date: string) => void;
}) {
  const loggable = new Set(loggableDates);
  const weeks: GamifyActivityDay[][] = [];
  for (let i = 0; i < activity.heatmap.length; i += 7) {
    weeks.push(activity.heatmap.slice(i, i + 7));
  }

  return (
    <div className="pixel-panel pixel-corners p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="text-xl" aria-hidden>
            🔥
          </span>
          <div>
            <p className="pixel-font text-xs text-[var(--gb-yellow)]">
              {activity.streakDays} DAY{activity.streakDays === 1 ? "" : "S"}
            </p>
            <p className="mt-1 text-[10px] text-[var(--gb-dim)]">Current streak</p>
          </div>
          {loggableDates.length > 0 ? (
            <button
              type="button"
              onClick={() => onLogDay(loggableDates[0])}
              title="Log quests you forgot to tick off on a past day"
              className="pixel-btn pixel-corners-sm pixel-font ml-1 px-2.5 py-1.5 text-[8px]"
            >
              📅 LOG PAST DAY
            </button>
          ) : null}
        </div>
        <div className="flex gap-[3px] overflow-x-auto pb-1">
          {weeks.map((week, wi) => (
            <div key={wi} className="flex flex-col gap-[3px]">
              {week.map((d) => {
                const canLog = loggable.has(d.date);
                const title = dayTitle(d, canLog);
                return canLog ? (
                  <button
                    key={d.date}
                    type="button"
                    title={title}
                    aria-label={title}
                    onClick={() => onLogDay(d.date)}
                    className="block h-[10px] w-[10px] cursor-pointer p-0 hover:outline hover:outline-1 hover:outline-[var(--gb-yellow)]"
                    style={{ background: intensityColor(d.count) }}
                  />
                ) : (
                  <span
                    key={d.date}
                    title={title}
                    className="block h-[10px] w-[10px]"
                    style={{ background: intensityColor(d.count) }}
                  />
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
