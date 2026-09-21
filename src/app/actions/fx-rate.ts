"use server";

import { fetchLiveUsdToPhpRate, getUsdToPhpRateFromDbOrEnv } from "@/lib/fx-rates";

/**
 * Realtime USD -> PHP rate for client components (e.g. the profit calculator).
 * Tries the live exchange-rate API first (1h edge cache), falling back to the
 * daily DB-cached rate (or env fallback) if the live call fails.
 */
export async function getCurrentUsdToPhpRate(): Promise<number> {
  const live = await fetchLiveUsdToPhpRate();
  if (live !== null) return live;
  return getUsdToPhpRateFromDbOrEnv();
}
