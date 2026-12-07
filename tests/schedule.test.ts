import assert from "node:assert/strict";
import { test } from "node:test";
import { scheduleForTick } from "../lib/importer/schedule";
import vercel from "../vercel.json";

test("the configured daily tick opens the next edition and a late delivery keeps it", () => {
  const cron = vercel.crons.find(
    (job) => job.path === "/api/cron/import-catalog",
  );
  assert.ok(cron);
  const [minute, hour, ...frequency] = cron.schedule.split(" ");
  assert.deepEqual(frequency, ["*", "*", "*"]);
  const tick = Date.UTC(2026, 11, 2, Number(hour), Number(minute));
  assert.equal(scheduleForTick(new Date(tick - 1)).day, "2026-12-02");
  const expected = {
    day: "2026-12-03",
    primaryAt: Date.parse("2026-12-03T00:30:00Z"),
    retryAt: Date.parse("2026-12-03T07:00:00Z"),
  };
  for (const delivery of [
    tick,
    tick + 59 * 60_000,
    Date.parse("2026-12-03T02:25:00Z"),
  ]) {
    assert.deepEqual(scheduleForTick(new Date(delivery)), expected);
  }
});

test("both windows follow Rome summer time", () => {
  assert.deepEqual(scheduleForTick(new Date("2026-07-14T22:00:00Z")), {
    day: "2026-07-15",
    primaryAt: Date.parse("2026-07-14T23:30:00Z"),
    retryAt: Date.parse("2026-07-15T06:00:00Z"),
  });
});

test("the two windows use different UTC offsets on the DST transition days", () => {
  const spring = scheduleForTick(new Date("2026-03-28T22:00:00Z"));
  const autumn = scheduleForTick(new Date("2026-10-24T22:00:00Z"));
  assert.equal(
    new Date(spring.primaryAt).toISOString(),
    "2026-03-29T00:30:00.000Z",
  );
  assert.equal(
    new Date(spring.retryAt).toISOString(),
    "2026-03-29T06:00:00.000Z",
  );
  assert.equal(
    new Date(autumn.primaryAt).toISOString(),
    "2026-10-24T23:30:00.000Z",
  );
  assert.equal(
    new Date(autumn.retryAt).toISOString(),
    "2026-10-25T07:00:00.000Z",
  );
});
