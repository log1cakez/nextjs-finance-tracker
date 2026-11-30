"use server";

import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getDb } from "@/db";
import { gamifyQuestCadence, gamifyQuests } from "@/db/schema";
import {
  GAMIFY_BACKFILL_DAYS,
  isBackfillableDay,
  parseUtcDay,
  toggleQuestCompletionForDay,
} from "@/lib/gamify-completion";
import { WEEKDAY_LABELS, type QuestCadence } from "@/lib/gamify-period";
import { getSessionUserId } from "@/lib/session";

const cadenceEnum = z.enum(gamifyQuestCadence.enumValues);
const weekdayEnum = z.enum(WEEKDAY_LABELS);

const questSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(120),
  statId: z.string().uuid("Pick a stat"),
  cadence: cadenceEnum,
  xp: z.coerce.number().int().min(1, "XP must be at least 1"),
});

function parseDaysOfWeek(formData: FormData, cadence: z.infer<typeof cadenceEnum>): string[] {
  if (cadence !== "daily") {
    return [];
  }
  const parsed = z.array(weekdayEnum).safeParse(formData.getAll("daysOfWeek"));
  return parsed.success ? parsed.data : [];
}

export type GamifyQuestActionState = {
  error?: string;
  success?: boolean;
};

async function assertOwnedStat(db: ReturnType<typeof getDb>, userId: string, statId: string) {
  const stat = await db.query.gamifyStats.findFirst({
    where: (t, { and: andFn, eq: eqFn }) => andFn(eqFn(t.id, statId), eqFn(t.userId, userId)),
  });
  return stat ?? null;
}

export async function createGamifyQuest(
  _prev: GamifyQuestActionState,
  formData: FormData,
): Promise<GamifyQuestActionState> {
  const userId = await getSessionUserId();
  if (!userId) {
    return { error: "Sign in required" };
  }
  const parsed = questSchema.safeParse({
    title: formData.get("title"),
    statId: formData.get("statId"),
    cadence: formData.get("cadence"),
    xp: formData.get("xp"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const db = getDb();
  const stat = await assertOwnedStat(db, userId, parsed.data.statId);
  if (!stat) {
    return { error: "Pick a valid stat" };
  }
  await db.insert(gamifyQuests).values({
    userId,
    statId: stat.id,
    title: parsed.data.title,
    cadence: parsed.data.cadence,
    xp: parsed.data.xp,
    daysOfWeekJson: JSON.stringify(parseDaysOfWeek(formData, parsed.data.cadence)),
  });
  revalidatePath("/gamify");
  return { success: true };
}

export async function updateGamifyQuest(
  _prev: GamifyQuestActionState,
  formData: FormData,
): Promise<GamifyQuestActionState> {
  const userId = await getSessionUserId();
  if (!userId) {
    return { error: "Sign in required" };
  }
  const id = formData.get("id");
  if (typeof id !== "string" || !z.string().uuid().safeParse(id).success) {
    return { error: "Invalid quest" };
  }
  const parsed = questSchema.safeParse({
    title: formData.get("title"),
    statId: formData.get("statId"),
    cadence: formData.get("cadence"),
    xp: formData.get("xp"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  }
  const db = getDb();
  const stat = await assertOwnedStat(db, userId, parsed.data.statId);
  if (!stat) {
    return { error: "Pick a valid stat" };
  }
  await db
    .update(gamifyQuests)
    .set({
      title: parsed.data.title,
      statId: stat.id,
      cadence: parsed.data.cadence,
      xp: parsed.data.xp,
      daysOfWeekJson: JSON.stringify(parseDaysOfWeek(formData, parsed.data.cadence)),
      updatedAt: new Date(),
    })
    .where(and(eq(gamifyQuests.id, id), eq(gamifyQuests.userId, userId)));
  revalidatePath("/gamify");
  return { success: true };
}

export async function deleteGamifyQuest(
  _prev: GamifyQuestActionState,
  formData: FormData,
): Promise<GamifyQuestActionState> {
  const userId = await getSessionUserId();
  if (!userId) {
    return { error: "Sign in required" };
  }
  const id = formData.get("id");
  if (typeof id !== "string" || !z.string().uuid().safeParse(id).success) {
    return { error: "Invalid quest" };
  }
  const db = getDb();
  await db.delete(gamifyQuests).where(and(eq(gamifyQuests.id, id), eq(gamifyQuests.userId, userId)));
  revalidatePath("/gamify");
  return { success: true };
}

/**
 * Persists a drag-and-drop reorder: `orderedIds` is the full, new order of every quest
 * within one cadence group. Writes sequential sortOrder to match, after verifying every
 * id actually belongs to this user and cadence (defense against a tampered client payload).
 */
export async function reorderGamifyQuests(
  cadence: QuestCadence,
  orderedIds: string[],
): Promise<{ error?: string }> {
  const userId = await getSessionUserId();
  if (!userId) {
    return { error: "Sign in required" };
  }
  if (!cadenceEnum.safeParse(cadence).success || !z.array(z.string().uuid()).min(1).safeParse(orderedIds).success) {
    return { error: "Invalid reorder request" };
  }

  const db = getDb();
  const siblings = await db.query.gamifyQuests.findMany({
    where: and(eq(gamifyQuests.userId, userId), eq(gamifyQuests.cadence, cadence)),
    columns: { id: true },
  });
  const ownedIds = new Set(siblings.map((s) => s.id));
  if (orderedIds.length !== ownedIds.size || !orderedIds.every((id) => ownedIds.has(id))) {
    return { error: "Quest list is out of date — refresh and try again." };
  }

  await Promise.all(
    orderedIds.map((id, sortOrder) =>
      db
        .update(gamifyQuests)
        .set({ sortOrder })
        .where(and(eq(gamifyQuests.id, id), eq(gamifyQuests.userId, userId))),
    ),
  );

  revalidatePath("/gamify");
  return {};
}

export async function toggleGamifyQuestCompletion(
  _prev: GamifyQuestActionState,
  formData: FormData,
): Promise<GamifyQuestActionState> {
  const userId = await getSessionUserId();
  if (!userId) {
    return { error: "Sign in required" };
  }
  const questId = formData.get("questId");
  if (typeof questId !== "string" || !z.string().uuid().safeParse(questId).success) {
    return { error: "Invalid quest" };
  }
  const result = await toggleQuestCompletionForDay(userId, questId, new Date(), { backfill: false });
  if (result.error) {
    return { error: result.error };
  }
  revalidatePath("/gamify");
  return { success: true };
}

/**
 * Logs (or un-logs) a quest for a past day the user forgot to record. Limited to the last
 * GAMIFY_BACKFILL_DAYS days. XP counts like normal and the day shows in the streak.
 */
export async function toggleGamifyQuestCompletionOnDate(
  questId: string,
  date: string,
): Promise<{ error?: string }> {
  const userId = await getSessionUserId();
  if (!userId) {
    return { error: "Sign in required" };
  }
  if (!z.string().uuid().safeParse(questId).success) {
    return { error: "Invalid quest" };
  }
  const day = parseUtcDay(date);
  if (!day || !isBackfillableDay(day)) {
    return { error: `You can only log quests for the last ${GAMIFY_BACKFILL_DAYS} days.` };
  }
  const result = await toggleQuestCompletionForDay(userId, questId, day, { backfill: true });
  if (result.error) {
    return result;
  }
  revalidatePath("/gamify");
  return {};
}
