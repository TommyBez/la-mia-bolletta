import { and, eq } from "drizzle-orm";
import { editions, slots } from "../db/schema";
import { withCatalogLock } from "./catalog-transaction";
import type { Fuel } from "./fuel";
import type { Slot } from "./slot";

export function claimSlot(
  day: string,
  fuel: Fuel,
  slot: Slot,
): Promise<"claimed" | "complete" | "incomplete"> {
  return withCatalogLock(fuel, async (tx) => {
    const [edition] = await tx
      .select({ id: editions.id })
      .from(editions)
      .where(and(eq(editions.day, day), eq(editions.fuel, fuel)))
      .limit(1);
    if (slot === "retry" && edition) return "complete";
    const [claimed] = await tx
      .insert(slots)
      .values({ day, fuel, slot })
      .onConflictDoNothing()
      .returning({ fuel: slots.fuel });
    if (claimed) return "claimed";
    return edition ? "complete" : "incomplete";
  });
}
