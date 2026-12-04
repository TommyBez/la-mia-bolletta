import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";

const ci = process.env.CI?.toLowerCase();
if (process.env.VERCEL === "1" || (ci && ci !== "false" && ci !== "0")) {
  const connectionString = process.env.DATABASE_URL_UNPOOLED;
  if (!connectionString) {
    throw new Error("Configurare DATABASE_URL_UNPOOLED per la build in CI.");
  }

  const client = new Client({
    connectionString,
    connectionTimeoutMillis: 15_000,
  });
  await client.connect();
  try {
    // Il lock copre anche la lettura del journal Drizzle, prima della transazione.
    await client.query("select pg_advisory_lock(183052, 0)");
    await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
    console.log("Migrazioni Drizzle completate.");
  } finally {
    await client.end();
  }
}
