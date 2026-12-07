import { attachDatabasePool } from "@vercel/functions";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { z } from "zod";
import * as schema from "./schema";

type CatalogConnection = { pool: Pool; db: NodePgDatabase<typeof schema> };
const globalDb = globalThis as typeof globalThis & {
  catalogConnection?: CatalogConnection;
};

export function getDb() {
  if (!globalDb.catalogConnection) {
    const url = z
      .url({ protocol: /^postgres(ql)?$/ })
      .safeParse(process.env.DATABASE_URL);
    if (!url.success) {
      throw new Error(
        "Configurare DATABASE_URL con la connessione PostgreSQL a Neon.",
      );
    }
    const pool = new Pool({
      connectionString: url.data,
      max: 4,
      connectionTimeoutMillis: 15_000,
      allowExitOnIdle: true,
    });
    pool.on("error", () => {
      // pg removes disconnected idle clients; subsequent requests acquire a new one.
      console.warn("Connessione PostgreSQL inattiva interrotta");
    });
    if (process.env.VERCEL) attachDatabasePool(pool);
    globalDb.catalogConnection = { pool, db: drizzle(pool, { schema }) };
  }
  return globalDb.catalogConnection.db;
}

export async function closeDb() {
  const connection = globalDb.catalogConnection;
  delete globalDb.catalogConnection;
  if (connection) await connection.pool.end();
}
