import vercel from "../../vercel.json";

function dailyTickUtcMinutes() {
  const job = vercel.crons.find(
    (job) => job.path === "/api/cron/import-catalog",
  );
  const tick = job?.schedule.match(/^(\d{1,2}) (\d{1,2}) \* \* \*$/);
  if (!tick || Number(tick[1]) > 59 || Number(tick[2]) > 23)
    throw new Error(
      "Il cron del catalogo deve avere un orario UTC giornaliero.",
    );
  return Number(tick[2]) * 60 + Number(tick[1]);
}

const editionOffsetMs = (24 * 60 - dailyTickUtcMinutes()) * 60_000;
const rome = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Rome",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

// The two import windows can have different UTC offsets on the same DST Sunday.
function romeInstant(day: string, time: string) {
  const desired = Date.parse(`${day}T${time}:00Z`);
  let guess = desired;
  for (let n = 0; n < 3; n++) {
    const parts = Object.fromEntries(
      rome.formatToParts(guess).map(({ type, value }) => [type, value]),
    );
    const displayed = Date.UTC(
      Number(parts.year),
      Number(parts.month) - 1,
      Number(parts.day),
      Number(parts.hour),
      Number(parts.minute),
    );
    if (displayed === desired) return guess;
    guess += desired - displayed;
  }
  throw new Error(`Orario di importazione inesistente: ${day} ${time}`);
}

export function scheduleForTick(now: Date) {
  // The daily tick opens the next edition, including deliveries delayed past midnight.
  const day = new Date(now.getTime() + editionOffsetMs)
    .toISOString()
    .slice(0, 10);
  return {
    day,
    primaryAt: romeInstant(day, "01:30"),
    retryAt: romeInstant(day, "08:00"),
  };
}

export type CatalogSchedule = ReturnType<typeof scheduleForTick>;
