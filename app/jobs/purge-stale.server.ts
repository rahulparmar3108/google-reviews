import { logger } from "../lib/logger.server";
import { purgeStaleReviews } from "../services/sync.service";

export async function runPurgeStaleJob(): Promise<{ purged: number }> {
  const purged = await purgeStaleReviews();
  if (purged > 0) {
    logger.info({ purged }, "Purged reviews older than 30 days");
  }
  return { purged };
}
