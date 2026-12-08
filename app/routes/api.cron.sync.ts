import type { ActionFunctionArgs } from "react-router";
import { getEnv } from "../lib/env.server";
import { runScheduledSyncTick } from "../jobs/sync-all.server";

export async function action({ request }: ActionFunctionArgs) {
  if (request.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  const secret = getEnv().SYNC_CRON_SECRET;
  const authHeader = request.headers.get("authorization") ?? "";
  const bearer = authHeader.startsWith("Bearer ")
    ? authHeader.slice(7).trim()
    : "";

  if (secret && bearer !== secret) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const summary = await runScheduledSyncTick();
  return Response.json({ ok: true, summary });
}
