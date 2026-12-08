import { schedule, type ScheduledTask } from "node-cron";
import db from "../db.server";
import { getEnv } from "../lib/env.server";
import { logger } from "../lib/logger.server";
import { syncShop } from "../services/sync.service";
import { runPurgeStaleJob } from "./purge-stale.server";

declare global {
  // eslint-disable-next-line no-var
  var __googleReviewsCronTask: ScheduledTask | undefined;
  // eslint-disable-next-line no-var
  var __googleReviewsTickRunning: boolean | undefined;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface SyncTickSummary {
  dueCount: number;
  succeeded: number;
  failed: number;
  purged: number;
}

export async function runScheduledSyncTick(): Promise<SyncTickSummary> {
  if (global.__googleReviewsTickRunning) {
    logger.info("Scheduled sync tick already in progress; skipping overlap");
    return { dueCount: 0, succeeded: 0, failed: 0, purged: 0 };
  }

  global.__googleReviewsTickRunning = true;
  try {
    const now = new Date();
    const dueConnections = await db.googleConnection.findMany({
      where: {
        status: { not: "disabled" },
        shop: { uninstalledAt: null },
        OR: [{ nextSyncAt: null }, { nextSyncAt: { lte: now } }],
      },
      select: { shopId: true, placeId: true },
      take: 50,
    });

    let succeeded = 0;
    let failed = 0;

    for (const conn of dueConnections) {
      try {
        await syncShop(conn.shopId, "cron");
        succeeded += 1;
      } catch (err) {
        failed += 1;
        logger.warn(
          { shopId: conn.shopId, err: err instanceof Error ? err.message : err },
          "Scheduled shop sync failed",
        );
      }
      // Stagger requests to prevent API spikes
      await sleep(250);
    }

    const { purged } = await runPurgeStaleJob();

    return {
      dueCount: dueConnections.length,
      succeeded,
      failed,
      purged,
    };
  } finally {
    global.__googleReviewsTickRunning = false;
  }
}

export function ensureAutoSyncSchedulerStarted() {
  if (process.env.NODE_ENV === "test") return;
  if (!getEnv().ENABLE_AUTO_SYNC_CRON) return;
  if (global.__googleReviewsCronTask) return;

  // Run every 15 minutes to pick up shops whose nextSyncAt is due
  global.__googleReviewsCronTask = schedule("*/15 * * * *", () => {
    void runScheduledSyncTick().catch((err) => {
      logger.error({ err }, "Unhandled error in scheduled sync tick");
    });
  });

  logger.info("Auto-sync cron scheduler initialized (every 15 minutes)");
}
