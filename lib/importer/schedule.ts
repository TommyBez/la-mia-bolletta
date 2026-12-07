const hour = 60 * 60 * 1000;
const cronHourUtc = 22;
const rome = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Rome",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

// Convert a Rome wall-clock time to an instant using the offset in effect
// at that time. The offset can differ between the two runs on a DST Sunday.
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
  // The tick at 22:00 UTC belongs to the following edition. A late delivery
  // after midnight UTC still belongs to that same edition.
  const day = new Date(now.getTime() + (24 - cronHourUtc) * hour)
    .toISOString()
    .slice(0, 10);
  return {
    day,
    primaryAt: romeInstant(day, "01:30"),
    retryAt: romeInstant(day, "08:00"),
  };
}

export type CatalogSchedule = ReturnType<typeof scheduleForTick>;
