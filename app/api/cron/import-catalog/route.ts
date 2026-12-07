import { timingSafeEqual } from "node:crypto";
import { start } from "workflow/api";
import { HookConflictError } from "workflow/errors";
import { scheduleForTick } from "@/lib/importer/schedule";
import { importDailyCatalog } from "@/workflows/import-catalog";

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const received = request.headers.get("authorization");
  if (!secret || !received) return new Response(null, { status: 401 });
  const expected = Buffer.from(`Bearer ${secret}`);
  const token = Buffer.from(received);
  if (token.length !== expected.length || !timingSafeEqual(token, expected)) {
    return new Response(null, { status: 401 });
  }

  const schedule = scheduleForTick(new Date());
  try {
    const run = await start(importDailyCatalog, [schedule], {
      experimental_hook: {
        token: `daily-catalog:${schedule.day}`,
        experimental_minRetention: "2 days",
      },
    });
    return Response.json(
      { day: schedule.day, runId: run.runId },
      { status: 202 },
    );
  } catch (error) {
    if (!HookConflictError.is(error)) throw error;
    return Response.json({
      day: schedule.day,
      runId: error.conflictingRunId,
      duplicate: true,
    });
  }
}
