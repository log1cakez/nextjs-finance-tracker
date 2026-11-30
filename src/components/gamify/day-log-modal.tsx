"use client";

import { useState, useTransition } from "react";
import type { GamifyBackfillDay, GamifyBackfillQuest } from "@/app/actions/gamify-dashboard";
import { toggleGamifyQuestCompletionOnDate } from "@/app/actions/gamify-quests";
import { useCenterToast } from "@/components/center-toast";
import { useGamifySound } from "@/components/gamify/gamify-sound-provider";
import { RetroModal } from "@/components/gamify/retro-modal";

const CADENCE_NOTE: Record<GamifyBackfillQuest["cadence"], string | null> = {
  daily: null,
  weekly: "that week",
  monthly: "that month",
};

function formatDay(date: string, index: number): string {
  if (index === 0) return "YESTERDAY";
  const d = new Date(`${date}T00:00:00.000Z`);
  return d
    .toLocaleDateString("en-AU", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })
    .toUpperCase();
}

/**
 * Lets the user tick off quests they did on a recent past day but forgot to log.
 * `days` comes from the dashboard (newest first) and refreshes after each toggle.
 */
export function DayLogModal({
  days,
  initialDate,
  onClose,
}: {
  days: GamifyBackfillDay[];
  initialDate: string;
  onClose: () => void;
}) {
  const { showToast } = useCenterToast();
  const { play } = useGamifySound();
  const [date, setDate] = useState(initialDate);
  const [pendingQuestId, setPendingQuestId] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  const index = Math.max(
    0,
    days.findIndex((d) => d.date === date),
  );
  const day = days[index];
  if (!day) return null;

  const earnedXp = day.quests.reduce((sum, q) => sum + (q.completed ? q.xp : 0), 0);

  function toggle(quest: GamifyBackfillQuest) {
    setPendingQuestId(quest.id);
    startTransition(async () => {
      const res = await toggleGamifyQuestCompletionOnDate(quest.id, day.date);
      setPendingQuestId(null);
      if (res.error) {
        showToast({ kind: "error", title: "Could not log quest", message: res.error, timeoutMs: 3200 });
      } else if (!quest.completed) {
        play("questDone");
      }
    });
  }

  return (
    <RetroModal title="LOG A PAST DAY" onClose={onClose}>
      <div className="mb-4 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setDate(days[index + 1]?.date ?? day.date)}
          disabled={index >= days.length - 1}
          aria-label="Previous day"
          className="pixel-btn pixel-corners-sm flex h-8 w-8 items-center justify-center text-sm disabled:opacity-30"
        >
          ◀
        </button>
        <div className="text-center">
          <p className="pixel-font text-[10px] text-[var(--gb-cyan)]">{formatDay(day.date, index)}</p>
          <p className="mt-1 text-[10px] text-[var(--gb-dim)]">
            {day.date} · +{earnedXp} XP logged
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDate(days[index - 1]?.date ?? day.date)}
          disabled={index <= 0}
          aria-label="Next day"
          className="pixel-btn pixel-corners-sm flex h-8 w-8 items-center justify-center text-sm disabled:opacity-30"
        >
          ▶
        </button>
      </div>

      {day.quests.length === 0 ? (
        <p className="py-6 text-center text-sm text-[var(--gb-dim)]">No quests were scheduled for this day.</p>
      ) : (
        <ul className="max-h-[50vh] space-y-2 overflow-y-auto">
          {day.quests.map((q) => {
            const note = CADENCE_NOTE[q.cadence];
            const busy = pendingQuestId === q.id;
            return (
              <li key={q.id} className="pixel-panel pixel-corners-sm flex items-center gap-2 p-3">
                <label className="-m-2 flex shrink-0 cursor-pointer items-center p-2">
                  <input
                    key={`${q.id}-${q.completed}`}
                    type="checkbox"
                    className="pixel-checkbox"
                    defaultChecked={q.completed}
                    disabled={busy}
                    onChange={() => toggle(q)}
                    aria-label={`Mark "${q.title}" done on ${day.date}`}
                  />
                </label>
                <div className="min-w-0 flex-1">
                  <p
                    className={`truncate text-sm ${
                      q.completed ? "text-[var(--gb-dim)] line-through" : "text-[var(--gb-text)]"
                    }`}
                  >
                    {q.title}
                  </p>
                  <p className="mt-0.5 text-[10px]" style={{ color: q.stat.color }}>
                    {q.stat.icon} {q.stat.name}
                    {note ? <span className="text-[var(--gb-dim)]"> · counts for {note}</span> : null}
                  </p>
                </div>
                <span className="pixel-font shrink-0 text-[10px] text-[var(--gb-yellow)]">+{q.xp}</span>
              </li>
            );
          })}
        </ul>
      )}
      <p className="mt-4 text-[10px] leading-relaxed text-[var(--gb-dim)]">
        Forgot to log something? Tick it here: you get the XP and the day counts toward your streak. You can go
        back up to {days.length} days.
      </p>
    </RetroModal>
  );
}
