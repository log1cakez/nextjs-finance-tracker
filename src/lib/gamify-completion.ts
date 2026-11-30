import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { gamifyQuestCompletions, gamifyQuests } from "@/db/schema";
import { dailyPeriodKey, isDueOnDate, parseDaysOfWeekJson, periodKeyForCadence } from "@/lib/gamify-period";

/** How many days back (not counting today) a quest can be logged late. */
export const GAMIFY_BACKFILL_DAYS = 7;

/** Parses "YYYY-MM-DD" to a UTC midnight Date, or null if malformed. */
export function parseUtcDay(date: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const d = new Date(`${date}T00:00:00.000Z`);
  return Number.isNaN(d.getTime()) || dailyPeriodKey(d) !== date ? null : d;
}

/** True if `day` is one of the last GAMIFY_BACKFILL_DAYS days before today (UTC). */
export function isBackfillableDay(day: Date, now = new Date()): boolean {
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const diffDays = Math.round((today - day.getTime()) / 86_400_000);
  return diffDays >= 1 && diffDays <= GAMIFY_BACKFILL_DAYS;
}

/**
 * Toggles one quest's completion for the period containing `day`. Server-only helper:
 * callers must have already authenticated `userId`.
 *
 * `backfill`: the completion is stamped at noon UTC of `day` so it shows on that day in
 * the heatmap / streak, rather than today.
 */
export async function toggleQuestCompletionForDay(
  userId: string,
  questId: string,
  day: Date,
  { backfill }: { backfill: boolean },
): Promise<{ error?: string }> {
  const db = getDb();
  const quest = await db.query.gamifyQuests.findFirst({
    where: and(eq(gamifyQuests.id, questId), eq(gamifyQuests.userId, userId)),
    with: { stat: true },
  });
  if (!quest) {
    return { error: "Quest not found" };
  }
  const periodKey = periodKeyForCadence(quest.cadence, day);
  const existing = await db.query.gamifyQuestCompletions.findFirst({
    where: and(
      eq(gamifyQuestCompletions.questId, quest.id),
      eq(gamifyQuestCompletions.periodKey, periodKey),
      eq(gamifyQuestCompletions.userId, userId),
    ),
  });
  if (existing) {
    await db
      .delete(gamifyQuestCompletions)
      .where(and(eq(gamifyQuestCompletions.id, existing.id), eq(gamifyQuestCompletions.userId, userId)));
    return {};
  }
  if (quest.cadence === "daily" && !isDueOnDate(parseDaysOfWeekJson(quest.daysOfWeekJson), day)) {
    return { error: backfill ? "This quest wasn't scheduled for that day." : "This quest isn't scheduled for today." };
  }
  await db.insert(gamifyQuestCompletions).values({
    userId,
    questId: quest.id,
    statId: quest.statId,
    questTitle: quest.title,
    statName: quest.stat.name,
    statIcon: quest.stat.icon,
    statColor: quest.stat.color,
    cadence: quest.cadence,
    xpAwarded: quest.xp,
    periodKey,
    ...(backfill
      ? {
          completedAt: new Date(
            Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 12),
          ),
        }
      : {}),
  });
  return {};
}
